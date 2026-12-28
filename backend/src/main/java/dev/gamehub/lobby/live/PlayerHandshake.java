package dev.gamehub.lobby.live;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.user.UserDirectory;
import java.util.Map;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

/** Everybody may connect who is logged in, which Spring Security has already checked. */
@Component
class PlayerHandshake implements HandshakeInterceptor {

    private final UserDirectory userDirectory;
    private final ConnectionLifetime connectionLifetime;

    PlayerHandshake(UserDirectory userDirectory, ConnectionLifetime connectionLifetime) {
        this.userDirectory = userDirectory;
        this.connectionLifetime = connectionLifetime;
    }

    @Override
    public boolean beforeHandshake(
            ServerHttpRequest request,
            ServerHttpResponse response,
            WebSocketHandler handler,
            Map<String, Object> attributes) {
        try {
            var userId = userDirectory.getUserId(request.getPrincipal().getName());
            attributes.put(Admission.ATTRIBUTE, new Admission(userId, connectionLifetime.calculateLifetime(request)));
            return true;
        } catch (ProblemException exception) {
            response.setStatusCode(exception.getStatus());
            return false;
        }
    }

    @Override
    public void afterHandshake(
            ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler, Exception exception) {}
}
