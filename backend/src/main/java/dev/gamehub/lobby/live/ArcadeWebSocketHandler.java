package dev.gamehub.lobby.live;

import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketSession;

/** The connections of everybody who has the arcade open. */
@Component
class ArcadeWebSocketHandler extends LiveWebSocketHandler {

    private final ArcadeAudience arcadeAudience;

    ArcadeWebSocketHandler(ArcadeAudience arcadeAudience, TaskScheduler taskScheduler) {
        super(arcadeAudience.getExecutor(), taskScheduler);
        this.arcadeAudience = arcadeAudience;
    }

    @Override
    void addConnection(WebSocketSession webSocketSession, LiveConnection connection) {
        arcadeAudience.addConnection(connection);
    }

    @Override
    void removeConnection(WebSocketSession webSocketSession, LiveConnection connection) {
        arcadeAudience.removeConnection(connection);
    }
}
