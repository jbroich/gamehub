package dev.gamehub.user.invitation;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.net.URI;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param lifetime how long somebody has time to use an invitation
 * @param groupLifetime the same for an invitation that several people can use
 * @param groupSize how many accounts such an invitation is good for
 * @param keycloakAdminUrl the administration of the realm. In the cluster, it cannot be reached from the internet.
 * @param clientId the client in Keycloak that may create accounts, separate from the one for the login
 */
@Validated
@ConfigurationProperties("gamehub.invitation")
record InvitationProperties(
        @NotNull Duration lifetime,
        @NotNull Duration groupLifetime,
        @Positive int groupSize,
        @NotNull URI keycloakAdminUrl,
        @NotBlank String clientId,
        @NotBlank String clientSecret) {

    /** Records print all their values, and the secret must not end up in a log. */
    @Override
    public String toString() {
        return "InvitationProperties[" + lifetime + ", " + keycloakAdminUrl + ", " + clientId + "]";
    }
}
