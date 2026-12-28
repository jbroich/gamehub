package dev.gamehub.lobby.live;

import dev.gamehub.platform.ProblemException;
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

    /** Under which name the connection remembers its lobby. */
    static final String LOBBY_ID = "lobbyId";

    private final LobbySnapshotService snapshotService;
    private final ConnectionLifetime connectionLifetime;

    LobbyHandshake(LobbySnapshotService snapshotService, ConnectionLifetime connectionLifetime) {
        this.snapshotService = snapshotService;
        this.connectionLifetime = connectionLifetime;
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
                attributes.put(LOBBY_ID, lobbyId);
                attributes.put(
                        Admission.ATTRIBUTE,
                        new Admission(userId.get(), connectionLifetime.calculateLifetime(request)));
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

    @Override
    public void afterHandshake(
            ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler, Exception exception) {}
}
