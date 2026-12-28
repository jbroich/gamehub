package dev.gamehub.lobby.push;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param allowedHosts push services of the browsers, including everything below these names. The address comes from the
 *     browser, and without this list, the hub would call whatever somebody enters.
 * @param maxDevices how many browsers of one player can receive messages
 * @param timeout how long the hub waits for a push service
 */
@Validated
@ConfigurationProperties("gamehub.push")
record PushProperties(
        @NotEmpty List<String> allowedHosts,
        @Positive int maxDevices,
        @NotNull Duration timeout) {}
