package dev.gamehub.platform.security;

import dev.gamehub.platform.HubProperties;
import dev.gamehub.platform.web.FrontendRequests;
import dev.gamehub.platform.web.Problems;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClientManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.security.web.savedrequest.NullRequestCache;

/**
 * Which filters check a request before it reaches a controller.
 *
 * <p>The order of the calls below does not matter, Spring Security sorts its filters itself. Only our own filters get
 * their place with {@code addFilterBefore}. To see the result, set the log level of
 * {@code org.springframework.security.web} to {@code DEBUG} and look for "Will secure" at startup.
 */
@Configuration
class SecurityConfiguration {

    private static final String CONTENT_SECURITY_POLICY =
            "default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'";

    /** For people who cannot log in, because they have no account yet or forgot their password. */
    private static final String[] ACCOUNT_CODE_PATHS = {"/api/v1/invitations/*", "/api/v1/password-resets/*"};

    /**
     * The files of the frontend, which contain nothing about games or players. The frontend sends everybody without a
     * login to Keycloak before it shows anything, see ADR 036. Without a login, so that loading a page does not ask Keycloak
     * once for every script. Comes after the rules for the port of the games, which has no pages.
     */
    @Bean
    @Order(0)
    SecurityFilterChain frontend(HttpSecurity http) throws Exception {
        return http.securityMatcher(FrontendRequests::isFrontendRequest)
                .authorizeHttpRequests(requests -> requests.anyRequest().permitAll())
                .sessionManagement(sessions -> sessions.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .csrf(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .headers(SecurityConfiguration::restrictPages)
                .build();
    }

    private static void restrictPages(HeadersConfigurer<HttpSecurity> headers) {
        headers.contentSecurityPolicy(csp -> csp.policyDirectives(CONTENT_SECURITY_POLICY))
                // The hub is for a circle of friends, so no search engine should list it.
                .addHeaderWriter(new StaticHeadersWriter("X-Robots-Tag", "noindex, nofollow"));
    }

    @Bean
    SecurityFilterChain hub(
            HttpSecurity http,
            HubProperties properties,
            Problems problems,
            LoginRequests loginRequests,
            KeycloakLogout keycloakLogout,
            OAuth2AuthorizedClientManager tokenRefresh,
            Clock clock)
            throws Exception {
        var startPage = properties.publicUrl() + "/";
        return http.authorizeHttpRequests(requests -> requests
                        // Errors were already checked as the request that caused them.
                        .dispatcherTypeMatchers(DispatcherType.ERROR)
                        .permitAll()
                        .requestMatchers("/actuator/health/**")
                        .permitAll()
                        .requestMatchers(HttpMethod.POST, ACCOUNT_CODE_PATHS)
                        .permitAll()
                        .requestMatchers("/api/v1/developer/**")
                        .hasRole("DEVELOPER")
                        .requestMatchers("/api/v1/admin/**")
                        .hasRole("ADMIN")
                        .requestMatchers("/api/v1/**", "/ws/**")
                        .authenticated()
                        .anyRequest()
                        .denyAll())
                .oauth2Login(login -> login
                        // Without this, Spring Security serves a login page of its own.
                        .loginPage("/oauth2/authorization/" + LoginConfiguration.KEYCLOAK)
                        .authorizationEndpoint(endpoint -> endpoint.authorizationRequestResolver(loginRequests))
                        .successHandler((request, response, authentication) -> {
                            request.getSession()
                                    .setMaxInactiveInterval(Math.toIntExact(
                                            properties.loginLifetime().toSeconds()));
                            createCsrfToken(request);
                            response.sendRedirect(properties.publicUrl() + loginRequests.getReturnPath(request));
                        })
                        .failureHandler(
                                (request, response, exception) -> response.sendRedirect(startPage + "?login=failed")))
                .logout(logout -> logout.logoutUrl("/api/v1/logout")
                        .addLogoutHandler(keycloakLogout)
                        .logoutSuccessHandler(keycloakLogout))
                // In the session on the server, because a game could overwrite a cookie. See ARCHITECTURE.md 8.1.
                .csrf(csrf -> csrf.csrfTokenRepository(new HttpSessionCsrfTokenRepository())
                        // These people have no login that another page could abuse. The code is the proof.
                        .ignoringRequestMatchers(ACCOUNT_CODE_PATHS))
                .addFilterBefore(new OriginFilter(properties.publicUrl().toString(), problems), CsrfFilter.class)
                .addFilterBefore(new RightsRefreshFilter(tokenRefresh, properties, clock), AuthorizationFilter.class)
                .exceptionHandling(errors -> errors.authenticationEntryPoint(
                                (request, response, exception) -> problems.sendProblem(
                                        response, HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Not logged in"))
                        .accessDeniedHandler((request, response, exception) -> {
                            if (exception instanceof CsrfException) {
                                problems.sendProblem(
                                        response,
                                        HttpStatus.FORBIDDEN,
                                        "CSRF_TOKEN_INVALID",
                                        "CSRF token is not valid");
                            } else {
                                problems.sendProblem(response, HttpStatus.FORBIDDEN, "ACCESS_DENIED", "Access denied");
                            }
                        }))
                .requestCache(cache -> cache.requestCache(new NullRequestCache()))
                .headers(SecurityConfiguration::restrictPages)
                .build();
    }

    /**
     * Otherwise the first request after the login creates the token. If several tabs load at the same time, each would
     * get its own, but only the last one would work.
     */
    private static void createCsrfToken(HttpServletRequest request) {
        ((CsrfToken) request.getAttribute(CsrfToken.class.getName())).getToken();
    }
}
