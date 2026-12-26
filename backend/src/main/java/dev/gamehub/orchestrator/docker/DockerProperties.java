package dev.gamehub.orchestrator.docker;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.net.URI;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param hubName tells the instances of this hub from those of others on the same machine. It removes every instance
 *     with its name that it does not know.
 * @param network where Traefik finds the instances
 * @param traefikAddress where the hub reaches Traefik
 * @param connectionTimeout how long it may take to reach Docker
 * @param answerTimeout how long Docker may take to answer, except for downloads
 * @param reachabilityTimeout how long an instance may take to answer when the hub checks whether it is ready
 */
@Validated
@ConfigurationProperties("gamehub.docker")
record DockerProperties(
        @NotBlank String hubName,
        @NotBlank String network,
        @NotNull URI traefikAddress,
        @NotNull Duration connectionTimeout,
        @NotNull Duration answerTimeout,
        @NotNull Duration reachabilityTimeout) {}
