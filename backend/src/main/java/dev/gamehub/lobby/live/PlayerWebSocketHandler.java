package dev.gamehub.lobby.live;

import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketSession;

/** The connections of everybody who has any page of the hub open. */
@Component
class PlayerWebSocketHandler extends LiveWebSocketHandler {

    private final PlayerAudiences playerAudiences;

    PlayerWebSocketHandler(PlayerAudiences playerAudiences, TaskScheduler taskScheduler) {
        super(playerAudiences.getExecutor(), taskScheduler);
        this.playerAudiences = playerAudiences;
    }

    @Override
    void addConnection(WebSocketSession webSocketSession, LiveConnection connection) {
        playerAudiences.addConnection(connection);
    }

    @Override
    void removeConnection(WebSocketSession webSocketSession, LiveConnection connection) {
        playerAudiences.removeConnection(connection);
    }
}
