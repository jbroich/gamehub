package dev.gamehub.session.lifecycle;

import jakarta.validation.constraints.NotNull;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.UUID;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param startLimit how long an instance may take to get ready
 * @param oneTimeCodeLifetime how long a one-time code is valid
 * @param instanceTokenGracePeriod how long an instance token stays valid after the end of its session
 * @param instanceTokenKey secret from which the instance tokens are derived. Whoever knows it can act as any game.
 * @param instanceAddress where browsers reach an instance, with {@code {id}} in place of the session ID
 */
@Validated
@ConfigurationProperties("gamehub.session")
public record SessionProperties(
        @NotNull Duration startLimit,
        @NotNull Duration oneTimeCodeLifetime,
        @NotNull Duration instanceTokenGracePeriod,
        String instanceTokenKey,
        String instanceAddress) {

    private static final int MIN_KEY_BYTES = 32;
    private static final String ID_PLACEHOLDER = "{id}";

    /** Without annotations, because Spring would print the refused key. */
    public SessionProperties {
        if (instanceTokenKey == null || instanceTokenKey.getBytes(StandardCharsets.UTF_8).length < MIN_KEY_BYTES) {
            throw new IllegalArgumentException(
                    "gamehub.session.instance-token-key must have at least " + MIN_KEY_BYTES + " bytes");
        }
        if (instanceAddress == null || !instanceAddress.contains(ID_PLACEHOLDER) || instanceAddress.endsWith("/")) {
            throw new IllegalArgumentException("gamehub.session.instance-address must contain " + ID_PLACEHOLDER
                    + " and must not end with a slash");
        }
    }

    /** Without hyphens, like the names of everything else that belongs to an instance. */
    public String createInstanceAddress(UUID sessionId) {
        return instanceAddress.replace(ID_PLACEHOLDER, sessionId.toString().replace("-", ""));
    }

    /** Records print all their values, and the key must not end up in a log. */
    @Override
    public String toString() {
        return "SessionProperties[" + instanceAddress + "]";
    }
}
