package dev.gamehub.session.gameapi;

import dev.gamehub.session.lifecycle.GameSession;
import dev.gamehub.session.lifecycle.GameSessionRepository;
import dev.gamehub.session.lifecycle.SessionProperties;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;

/**
 * Creates and checks the tokens with which instances call the Game API.
 *
 * <p>A token consists of the session ID and a signature over it, which only the hub can create. So the hub does not
 * need to store any token, and a repeated start gives an instance the same one again. Games treat it as a random text.
 */
@Component
public class InstanceTokens {

    private static final String ALGORITHM = "HmacSHA256";
    private static final char SEPARATOR = '.';

    private final GameSessionRepository sessionRepository;
    private final SessionProperties properties;
    private final Clock clock;

    InstanceTokens(GameSessionRepository sessionRepository, SessionProperties properties, Clock clock) {
        this.sessionRepository = sessionRepository;
        this.properties = properties;
        this.clock = clock;
    }

    public String createToken(UUID sessionId) {
        return sessionId.toString() + SEPARATOR + sign(sessionId);
    }

    /** Returns the ID of the session that the token belongs to, or nothing if the token is not valid (anymore). */
    Optional<UUID> findSessionId(String token) {
        return parseSessionId(token)
                .filter(sessionId -> isSameText(createToken(sessionId), token))
                .flatMap(sessionRepository::findById)
                .filter(this::isInstanceStillExpected)
                .map(GameSession::getId);
    }

    private static Optional<UUID> parseSessionId(String token) {
        var separatorPosition = token.indexOf(SEPARATOR);
        if (separatorPosition < 0) return Optional.empty();
        try {
            return Optional.of(UUID.fromString(token.substring(0, separatorPosition)));
        } catch (IllegalArgumentException exception) {
            return Optional.empty();
        }
    }

    /**
     * Always takes the same time. A normal comparison stops at the first difference, so that an attacker could find
     * out a signature character by character.
     */
    private static boolean isSameText(String expectedText, String text) {
        return MessageDigest.isEqual(
                expectedText.getBytes(StandardCharsets.UTF_8), text.getBytes(StandardCharsets.UTF_8));
    }

    /**
     * Also for a while after the end. A game only learns from its next heartbeat that the session was cancelled, and it
     * repeats its result if the answer got lost.
     */
    private boolean isInstanceStillExpected(GameSession session) {
        return !session.isEnded()
                || clock.instant().isBefore(session.getEndedAt().plus(properties.instanceTokenGracePeriod()));
    }

    private String sign(UUID sessionId) {
        try {
            var signatureAlgorithm = Mac.getInstance(ALGORITHM);
            var key = properties.instanceTokenKey().getBytes(StandardCharsets.UTF_8);
            signatureAlgorithm.init(new SecretKeySpec(key, ALGORITHM));
            var signature = signatureAlgorithm.doFinal(sessionId.toString().getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(signature);
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("Every Java installation supports " + ALGORITHM, exception);
        }
    }
}
