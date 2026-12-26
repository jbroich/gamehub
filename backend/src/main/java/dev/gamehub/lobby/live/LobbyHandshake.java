package dev.gamehub.lobby.live;

import dev.gamehub.lobby.state.LobbyProperties;
import dev.gamehub.platform.LoginTokens;
import dev.gamehub.platform.ProblemException;
import java.time.Clock;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

/**
 * Decides who may connect, while the connection is still an ordinary request. Spring Security has already checked the
 * login. The browser does not tell the page why it was refused, so an answer without a text is enough.
 */
@Component
class LobbyHandshake implements HandshakeInterceptor {

    /** @param lifetime how long the login is certain, see ADR 020 */
    record Admission(UUID lobbyId, UUID userId, Duration lifetime) {}

    static final String ADMISSION = Admission.class.getName();

    private final LobbySnapshotService snapshotService;
    private final LoginTokens loginTokens;
    private final LobbyProperties properties;
    private final Clock clock;

    LobbyHandshake(
            LobbySnapshotService snapshotService, LoginTokens loginTokens, LobbyProperties properties, Clock clock) {
        this.snapshotService = snapshotService;
        this.loginTokens = loginTokens;
        this.properties = properties;
        this.clock = clock;
    }

    @Override
    public boolean beforeHandshake(
            ServerHttpRequest request,
            ServerHttpResponse response,
            WebSocketHandler handler,
            Map<String, Object> attributes) {
        try {
            var lobbyId = UUID.fromString(findPathVariable(request, "lobbyId"));
            var userId =
                    snapshotService.findMember(lobbyId, request.getPrincipal().getName());
            if (userId.isPresent()) {
                attributes.put(ADMISSION, new Admission(lobbyId, userId.get(), calculateLifetime(request)));
                return true;
            }
            response.setStatusCode(HttpStatus.NOT_FOUND);
        } catch (IllegalArgumentException exception) {
            response.setStatusCode(HttpStatus.NOT_FOUND);
        } catch (ProblemException exception) {
            response.setStatusCode(exception.getStatus());
        }
        return false;
    }

    private static String findPathVariable(ServerHttpRequest request, String name) {
        var servletRequest = ((ServletServerHttpRequest) request).getServletRequest();
        var pathVariables = (Map<?, ?>) servletRequest.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
        return String.valueOf(pathVariables.get(name));
    }

    /** The token has only expired already if Keycloak did not answer. */
    private Duration calculateLifetime(ServerHttpRequest request) {
        return loginTokens
                .findExpiry(((ServletServerHttpRequest) request).getServletRequest())
                .map(expiry -> Duration.between(clock.instant(), expiry))
                .filter(Duration::isPositive)
                .orElse(properties.outageConnectionLifetime());
    }

    @Override
    public void afterHandshake(
            ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler, Exception exception) {}
}
