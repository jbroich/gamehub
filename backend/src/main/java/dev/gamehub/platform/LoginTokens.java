package dev.gamehub.platform;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.Optional;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClient;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizedClientRepository;
import org.springframework.stereotype.Component;

/** The tokens from Keycloak behind a login. They never leave this class. */
@Component
public class LoginTokens {

    private final OAuth2AuthorizedClientRepository authorizedClients;

    LoginTokens(OAuth2AuthorizedClientRepository authorizedClients) {
        this.authorizedClients = authorizedClients;
    }

    /** Until when the roles of the logged-in user are certain. After that, the next request asks Keycloak again. */
    public Optional<Instant> findExpiry(HttpServletRequest request) {
        if (!(SecurityContextHolder.getContext().getAuthentication() instanceof OAuth2AuthenticationToken login)) {
            return Optional.empty();
        }
        OAuth2AuthorizedClient authorizedClient =
                authorizedClients.loadAuthorizedClient(login.getAuthorizedClientRegistrationId(), login, request);
        return Optional.ofNullable(authorizedClient)
                .map(tokens -> tokens.getAccessToken().getExpiresAt());
    }
}
