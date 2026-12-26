package dev.gamehub.platform.security;

import dev.gamehub.platform.HubProperties;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.client.ClientAuthorizationException;
import org.springframework.security.oauth2.client.OAuth2AuthorizeRequest;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClientManager;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Applies changes in Keycloak to players who are logged in. Whenever the short-lived token has expired, Keycloak
 * issues a new one with the current roles, or refuses because the account was disabled. See ADR 018.
 */
class RightsRefreshFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(RightsRefreshFilter.class);

    private final OAuth2AuthorizedClientManager authorizedClientManager;
    private final Clock clock;
    private final Duration pauseAfterOutage;
    private volatile Instant nextRefreshAttempt = Instant.MIN;

    RightsRefreshFilter(OAuth2AuthorizedClientManager authorizedClientManager, HubProperties properties, Clock clock) {
        this.authorizedClientManager = authorizedClientManager;
        this.clock = clock;
        this.pauseAfterOutage = properties.keycloak().pauseAfterOutage();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication instanceof OAuth2AuthenticationToken authenticationToken
                && !clock.instant().isBefore(nextRefreshAttempt)
                && !isLoginStillValid(authenticationToken, request, response)) {
            new SecurityContextLogoutHandler().logout(request, response, authenticationToken);
        }
        chain.doFilter(request, response);
    }

    private boolean isLoginStillValid(
            OAuth2AuthenticationToken authenticationToken, HttpServletRequest request, HttpServletResponse response) {
        try {
            var authorizedClient = authorizedClientManager.authorize(OAuth2AuthorizeRequest.withClientRegistrationId(
                            authenticationToken.getAuthorizedClientRegistrationId())
                    .principal(authenticationToken)
                    .attribute(HttpServletRequest.class.getName(), request)
                    .attribute(HttpServletResponse.class.getName(), response)
                    .build());
            return authorizedClient != null;
        } catch (ClientAuthorizationException exception) {
            if (OAuth2ErrorCodes.INVALID_GRANT.equals(exception.getError().getErrorCode())) return false;
            pauseRefreshing(exception);
            return true;
        } catch (OAuth2AuthenticationException exception) {
            if (exception.getCause() instanceof JwtException && !(exception.getCause() instanceof BadJwtException)) {
                // The token itself may be fine, but the hub could not get the keys to check it.
                pauseRefreshing(exception);
                return true;
            }
            log.warn("Keycloak renewed a login with an unusable token: {}", exception.getMessage());
            return false;
        }
    }

    /**
     * An outage must not throw everyone out of their lobbies. Asking again right away would only slow down every
     * request.
     */
    private void pauseRefreshing(Exception exception) {
        nextRefreshAttempt = clock.instant().plus(pauseAfterOutage);
        log.warn("Keycloak did not renew a login, the last known roles stay valid: {}", exception.getMessage());
    }
}
