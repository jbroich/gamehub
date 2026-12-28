package dev.gamehub.lobby.live;

import java.util.UUID;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketSession;

/** The connections of everybody who has a lobby open. */
@Component
class LobbyWebSocketHandler extends LiveWebSocketHandler {

    private final LobbyAudiences lobbyAudiences;

    LobbyWebSocketHandler(LobbyAudiences lobbyAudiences, TaskScheduler taskScheduler) {
        super(lobbyAudiences.getExecutor(), taskScheduler);
        this.lobbyAudiences = lobbyAudiences;
    }

    @Override
    void addConnection(WebSocketSession webSocketSession, LiveConnection connection) {
        lobbyAudiences.addConnection(getLobbyId(webSocketSession), connection);
    }

    @Override
    void removeConnection(WebSocketSession webSocketSession, LiveConnection connection) {
        lobbyAudiences.removeConnection(getLobbyId(webSocketSession), connection);
    }

    private static UUID getLobbyId(WebSocketSession webSocketSession) {
        return (UUID) webSocketSession.getAttributes().get(LobbyHandshake.LOBBY_ID);
    }
}
