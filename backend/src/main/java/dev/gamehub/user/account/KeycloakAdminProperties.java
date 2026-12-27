package dev.gamehub.user.account;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.net.URI;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Shares its prefix with the settings for invitations, which needed it first.
 *
 * @param keycloakAdminUrl the administration of the realm. In the cluster, it cannot be reached from the internet.
 * @param clientId the client in Keycloak that may manage accounts, separate from the one for the login
 */
@Validated
@ConfigurationProperties("gamehub.invitation")
record KeycloakAdminProperties(
        @NotNull URI keycloakAdminUrl,
        @NotBlank String clientId,
        @NotBlank String clientSecret) {

    /** Records print all their values, and the secret must not end up in a log. */
    @Override
    public String toString() {
        return "KeycloakAdminProperties[" + keycloakAdminUrl + ", " + clientId + "]";
    }
}
