package dev.gamehub.session.reconciler;

import jakarta.validation.constraints.NotNull;
import java.net.URI;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param interval pause between two comparisons
 * @param heartbeatLimit how long a game may stay silent
 * @param joinLimit how long a game waits for its first player
 * @param resultGracePeriod how long an instance stays after the end, so that players see the final screen
 * @param gameApiUrl where instances reach the Game API, including its version
 */
@Validated
@ConfigurationProperties("gamehub.reconciler")
record ReconcilerProperties(
        @NotNull Duration interval,
        @NotNull Duration heartbeatLimit,
        @NotNull Duration joinLimit,
        @NotNull Duration resultGracePeriod,
        @NotNull URI gameApiUrl) {}
