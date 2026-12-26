package dev.gamehub.platform.security;

import dev.gamehub.platform.web.Problems;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClient;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizedClientRepository;
import org.springframework.security.web.authentication.logout.LogoutHandler;
import org.springframework.security.web.authentication.logout.LogoutSuccessHandler;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;

/** Logs out of Keycloak too, otherwise the next click on "Log in" would need no password. */
@Component
class KeycloakLogout implements LogoutHandler, LogoutSuccessHandler {

    private static final Logger log = LoggerFactory.getLogger(KeycloakLogout.class);
    private static final String KEYCLOAK_LOGOUT_FAILED = KeycloakLogout.class.getName() + ".failed";

    private final OAuth2AuthorizedClientRepository authorizedClients;
    private final KeycloakClient keycloakClient;
    private final Problems problems;

    KeycloakLogout(
            OAuth2AuthorizedClientRepository authorizedClients, KeycloakClient keycloakClient, Problems problems) {
        this.authorizedClients = authorizedClients;
        this.keycloakClient = keycloakClient;
        this.problems = problems;
    }

    @Override
    public void logout(HttpServletRequest request, HttpServletResponse response, Authentication authentication) {
        if (authentication == null) return;
        OAuth2AuthorizedClient authorizedClient =
                authorizedClients.loadAuthorizedClient(LoginConfiguration.KEYCLOAK, authentication, request);
        if (authorizedClient == null || authorizedClient.getRefreshToken() == null) return;
        try {
            keycloakClient.endLogin(authorizedClient.getRefreshToken().getTokenValue());
        } catch (RestClientException exception) {
            log.warn("Keycloak did not confirm a logout: {}", exception.getMessage());
            request.setAttribute(KEYCLOAK_LOGOUT_FAILED, true);
        }
    }

    @Override
    public void onLogoutSuccess(HttpServletRequest request, HttpServletResponse response, Authentication authentication)
            throws IOException {
        if (request.getAttribute(KEYCLOAK_LOGOUT_FAILED) == null) {
            response.setStatus(HttpStatus.NO_CONTENT.value());
        } else {
            problems.sendProblem(
                    response,
                    HttpStatus.BAD_GATEWAY,
                    "LOGOUT_INCOMPLETE",
                    "Logged out of the GameHub, but the login service did not answer");
        }
    }
}
