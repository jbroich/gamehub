package dev.gamehub.session.gameapi;

import dev.gamehub.platform.ProblemException;
import jakarta.servlet.DispatcherType;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;

/**
 * Checks everything that arrives at the port for games. The other port keeps the rules of the hub, which refuse the
 * paths of the Game API like any other unknown path.
 */
@Configuration
class GameApiSecurityConfiguration {

    static final String BASE_PATH = "/game-api/v1";

    /** First, because the rules of the hub apply to every request that nobody else is responsible for. */
    @Bean
    @Order(Ordered.HIGHEST_PRECEDENCE)
    SecurityFilterChain gameApi(
            HttpSecurity http,
            GameApiConnector gameApiConnector,
            InstanceTokens instanceTokens,
            @Qualifier("handlerExceptionResolver") HandlerExceptionResolver exceptionResolver)
            throws Exception {
        var tokenInvalid =
                new ProblemException(HttpStatus.UNAUTHORIZED, "TOKEN_INVALID", "Instance token is not valid");
        var notFound = new ProblemException(HttpStatus.NOT_FOUND, "NOT_FOUND", "This does not exist");
        return http.securityMatcher(gameApiConnector::hasReceived)
                .authorizeHttpRequests(requests -> requests
                        // Errors were already checked as the request that caused them.
                        .dispatcherTypeMatchers(DispatcherType.ERROR)
                        .permitAll()
                        .requestMatchers(BASE_PATH + "/**")
                        .authenticated()
                        .anyRequest()
                        .denyAll())
                .addFilterBefore(new InstanceTokenFilter(instanceTokens), AuthorizationFilter.class)
                // Lets the hub answer as if a controller had thrown the exception, so that all errors look the same.
                .exceptionHandling(errors -> errors.authenticationEntryPoint((request, response, exception) ->
                                exceptionResolver.resolveException(request, response, null, tokenInvalid))
                        .accessDeniedHandler((request, response, exception) ->
                                exceptionResolver.resolveException(request, response, null, notFound)))
                .sessionManagement(sessions -> sessions.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                // Protects cookies, which do not exist here.
                .csrf(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .build();
    }
}
