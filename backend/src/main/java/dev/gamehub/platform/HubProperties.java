package dev.gamehub.platform;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.net.URI;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param publicUrl address of the hub in the browser, without a path
 * @param loginLifetime how long a login lasts without use
 */
@Validated
@ConfigurationProperties("gamehub")
public record HubProperties(
        @NotNull URI publicUrl,
        @NotNull Duration loginLifetime,
        @NotNull @Valid Keycloak keycloak) {

    public HubProperties {
        if (publicUrl != null
                && (publicUrl.getHost() == null || !publicUrl.getPath().isEmpty())) {
            throw new IllegalArgumentException("gamehub.public-url must be an address without a path");
        }
    }

    /**
     * @param timeout how long the hub waits for an answer
     * @param pauseAfterOutage how long the hub does not ask again after Keycloak did not answer
     */
    public record Keycloak(
            @NotNull URI realmUrl,
            @NotBlank String clientId,
            @NotBlank String clientSecret,
            @NotNull Duration timeout,
            @NotNull Duration pauseAfterOutage) {

        public String getEndpointUrl(String endpointName) {
            return realmUrl + "/protocol/openid-connect/" + endpointName;
        }

        /** Records print all their values, and this one must not end up in a log. */
        @Override
        public String toString() {
            return "Keycloak[" + realmUrl + ", " + clientId + "]";
        }
    }
}
