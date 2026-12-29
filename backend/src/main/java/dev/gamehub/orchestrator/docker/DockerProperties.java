package dev.gamehub.orchestrator.docker;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param hubName tells the instances of this hub from those of others on the same machine. It removes every instance
 *     with its name that it does not know.
 * @param network where Traefik finds the instances
 * @param traefikAddress where the hub reaches Traefik
 * @param registryLogins for private images. Empty if there are none, see ADR 033.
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
        List<@Valid RegistryLogin> registryLogins,
        @NotNull Duration connectionTimeout,
        @NotNull Duration answerTimeout,
        @NotNull Duration reachabilityTimeout) {

    DockerProperties {
        registryLogins = registryLogins == null ? List.of() : List.copyOf(registryLogins);
    }

    /** @param registry how image names refer to it, for example {@code ghcr.io} */
    record RegistryLogin(
            @NotBlank String registry,
            @NotBlank String username,
            @NotBlank String password) {

        /** Records print all their values, and the password must not end up in a log. */
        @Override
        public String toString() {
            return "RegistryLogin[" + username + " at " + registry + "]";
        }
    }
}
