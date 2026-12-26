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
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Applies changes in Keycloak to players who are logged in. Whenever the short-lived token has expired, Keycloak
 * issues a new one with the current roles, or refuses because the account was disabled. See ADR 018.
 */
class RightsRefreshFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(RightsRefreshFilter.class);

    private final OAuth2AuthorizedClientManager tokens;
    private final Clock clock;
    private final Duration pauseAfterOutage;
    private volatile Instant nextAttempt = Instant.MIN;

    RightsRefreshFilter(OAuth2AuthorizedClientManager tokens, HubProperties properties, Clock clock) {
        this.tokens = tokens;
        this.clock = clock;
        this.pauseAfterOutage = properties.keycloak().pauseAfterOutage();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication instanceof OAuth2AuthenticationToken login
                && !clock.instant().isBefore(nextAttempt)
                && !isStillValid(login, request, response)) {
            new SecurityContextLogoutHandler().logout(request, response, login);
        }
        chain.doFilter(request, response);
    }

    private boolean isStillValid(
            OAuth2AuthenticationToken login, HttpServletRequest request, HttpServletResponse response) {
        try {
            var token = tokens.authorize(
                    OAuth2AuthorizeRequest.withClientRegistrationId(login.getAuthorizedClientRegistrationId())
                            .principal(login)
                            .attribute(HttpServletRequest.class.getName(), request)
                            .attribute(HttpServletResponse.class.getName(), response)
                            .build());
            return token != null;
        } catch (ClientAuthorizationException e) {
            if (OAuth2ErrorCodes.INVALID_GRANT.equals(e.getError().getErrorCode())) return false;
            // An outage must not throw everyone out of their lobbies. Asking again right away would only slow down
            // every request.
            nextAttempt = clock.instant().plus(pauseAfterOutage);
            log.warn("Keycloak did not renew a login, the last known roles stay valid: {}", e.getMessage());
            return true;
        } catch (OAuth2AuthenticationException e) {
            log.warn("Keycloak renewed a login with an unusable token: {}", e.getMessage());
            return false;
        }
    }
}
