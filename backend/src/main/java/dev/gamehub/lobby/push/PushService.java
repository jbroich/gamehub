package dev.gamehub.lobby.push;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.user.AccountDeleted;
import dev.gamehub.user.UserDirectory;
import java.net.URI;
import java.security.spec.InvalidKeySpecException;
import java.time.Clock;
import java.util.Base64;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Which browsers receive calls without an open page. See ADR 031. */
@Service
public class PushService {

    private static final int MAX_ENDPOINT_LENGTH = 1000;

    private final PushSubscriptionRepository subscriptionRepository;
    private final PushProperties properties;
    private final UserDirectory userDirectory;
    private final Clock clock;

    PushService(
            PushSubscriptionRepository subscriptionRepository,
            PushProperties properties,
            UserDirectory userDirectory,
            Clock clock) {
        this.subscriptionRepository = subscriptionRepository;
        this.properties = properties;
        this.userDirectory = userDirectory;
        this.clock = clock;
    }

    /** Safe to repeat. Refuses with {@code PUSH_SUBSCRIPTION_INVALID} what no browser would send. */
    @Transactional
    void subscribe(String keycloakSubject, String endpoint, String publicKey, String authSecret) {
        requireKnownPushService(endpoint);
        var userId = userDirectory.getUserId(keycloakSubject);
        subscriptionRepository.save(
                UUID.randomUUID(),
                userId,
                endpoint,
                decodePublicKey(publicKey),
                decodeAuthSecret(authSecret),
                clock.instant());
        subscriptionRepository.deleteOldest(userId, properties.maxDevices());
    }

    private void requireKnownPushService(String endpoint) {
        if (endpoint == null || endpoint.length() > MAX_ENDPOINT_LENGTH) throw createInvalid();
        URI address;
        try {
            address = URI.create(endpoint);
        } catch (IllegalArgumentException exception) {
            throw createInvalid();
        }
        var isAllowed = "https".equals(address.getScheme())
                && address.getHost() != null
                && address.getUserInfo() == null
                && address.getPort() == -1
                && properties.allowedHosts().stream()
                        .anyMatch(allowedHost -> address.getHost().equals(allowedHost)
                                || address.getHost().endsWith("." + allowedHost));
        if (!isAllowed) throw createInvalid();
    }

    private static byte[] decodePublicKey(String publicKey) {
        var encodedPoint = decode(publicKey);
        try {
            EllipticCurve.decodePoint(encodedPoint);
        } catch (InvalidKeySpecException exception) {
            throw createInvalid();
        }
        return encodedPoint;
    }

    private static byte[] decodeAuthSecret(String authSecret) {
        var decodedSecret = decode(authSecret);
        if (decodedSecret.length != PushEncryption.AUTH_SECRET_LENGTH) throw createInvalid();
        return decodedSecret;
    }

    private static byte[] decode(String text) {
        if (text == null) throw createInvalid();
        try {
            return Base64.getUrlDecoder().decode(text);
        } catch (IllegalArgumentException exception) {
            throw createInvalid();
        }
    }

    private static ProblemException createInvalid() {
        return new ProblemException(
                HttpStatus.BAD_REQUEST, "PUSH_SUBSCRIPTION_INVALID", "This subscription is not valid");
    }

    /** Safe to repeat. */
    @Transactional
    void unsubscribe(String keycloakSubject, String endpoint) {
        subscriptionRepository.delete(userDirectory.getUserId(keycloakSubject), endpoint);
    }

    /** Everybody who can be called although they have no page open. */
    @Transactional(readOnly = true)
    public Set<UUID> findReachableUserIds() {
        return subscriptionRepository.findUserIds();
    }

    @Transactional(readOnly = true)
    List<PushSubscription> findSubscriptions(UUID userId) {
        return subscriptionRepository.findByUserId(userId);
    }

    /** The browser has unsubscribed, or the player removed the permission. */
    @Transactional
    void forgetEndpoint(String endpoint) {
        subscriptionRepository.deleteByEndpoint(endpoint);
    }

    /** Within the transaction that deletes the account. */
    @EventListener
    void removeReferences(AccountDeleted event) {
        subscriptionRepository.deleteByUserId(event.userId());
    }
}
