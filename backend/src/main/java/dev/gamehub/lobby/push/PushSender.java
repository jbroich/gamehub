package dev.gamehub.lobby.push;

import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpClient.Redirect;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.security.GeneralSecurityException;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** Hands messages to the push services of the browsers. Never logs an address, because it is a secret of the browser. */
@Component
public class PushSender {

    private static final Logger log = LoggerFactory.getLogger(PushSender.class);

    private final PushService pushService;
    private final PushKey pushKey;
    private final PushProperties properties;
    private final JsonMapper jsonMapper;
    private final HttpClient httpClient;

    /** Whoever calls a player should not have to wait for a push service. */
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();

    PushSender(PushService pushService, PushKey pushKey, PushProperties properties, JsonMapper jsonMapper) {
        this.pushService = pushService;
        this.pushKey = pushKey;
        this.properties = properties;
        this.jsonMapper = jsonMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(properties.timeout())
                // Would lead past the list of allowed hosts.
                .followRedirects(Redirect.NEVER)
                .build();
    }

    @PreDestroy
    void stopSending() throws InterruptedException {
        executor.shutdown();
        executor.awaitTermination(5, TimeUnit.SECONDS);
        httpClient.shutdownNow();
    }

    /**
     * To all browsers of the player, in the background.
     *
     * @param lifetime how long the push service tries to deliver it, for example while a phone is off
     */
    public void sendLater(UUID userId, PushMessage message, Duration lifetime) {
        executor.execute(() -> {
            var content = jsonMapper.writeValueAsBytes(message);
            // One after the other is fast enough for a few browsers, and none of them stops the others.
            for (var subscription : pushService.findSubscriptions(userId)) {
                send(subscription, content, message.lobbyId(), lifetime);
            }
        });
    }

    private void send(PushSubscription subscription, byte[] content, UUID lobbyId, Duration lifetime) {
        var endpoint = URI.create(subscription.getEndpoint());
        try {
            var browserKey = EllipticCurve.decodePoint(subscription.getPublicKey());
            var body = PushEncryption.encrypt(content, browserKey, subscription.getAuthSecret());
            var request = HttpRequest.newBuilder(endpoint)
                    .timeout(properties.timeout())
                    .header("Authorization", pushKey.createAuthorization(endpoint))
                    .header("Content-Type", "application/octet-stream")
                    .header("Content-Encoding", "aes128gcm")
                    .header("TTL", String.valueOf(lifetime.toSeconds()))
                    // Also wakes up a phone that is saving energy.
                    .header("Urgency", "high")
                    // A phone that was off only gets the latest one of each lobby.
                    .header("Topic", lobbyId.toString().replace("-", ""))
                    .POST(BodyPublishers.ofByteArray(body))
                    .build();
            var status = httpClient.send(request, BodyHandlers.discarding()).statusCode();
            if (status == 404 || status == 410) {
                pushService.forgetEndpoint(subscription.getEndpoint());
            } else if (status >= 300) {
                log.warn("The push service {} refused a message with status {}", endpoint.getHost(), status);
            }
        } catch (IOException | GeneralSecurityException exception) {
            log.warn(
                    "Could not send a message to the push service {}: {}",
                    endpoint.getHost(),
                    exception.getClass().getSimpleName());
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
        }
    }
}
