package dev.gamehub.lobby.live;

import dev.gamehub.lobby.live.LobbyHandshake.Admission;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.PongMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.AbstractWebSocketHandler;

/** Spring calls this for every connection. Messages from the browser are ignored, commands go through REST (ADR 006). */
@Component
class LobbyWebSocketHandler extends AbstractWebSocketHandler {

    private final LobbyAudiences lobbyAudiences;
    private final TaskScheduler taskScheduler;
    private final Map<String, LobbyConnection> connectionsBySessionId = new ConcurrentHashMap<>();

    LobbyWebSocketHandler(LobbyAudiences lobbyAudiences, TaskScheduler taskScheduler) {
        this.lobbyAudiences = lobbyAudiences;
        this.taskScheduler = taskScheduler;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession webSocketSession) {
        var admission = getAdmission(webSocketSession);
        var connection = new LobbyConnection(admission.userId(), webSocketSession, lobbyAudiences.getExecutor());
        connectionsBySessionId.put(webSocketSession.getId(), connection);
        lobbyAudiences.addConnection(admission.lobbyId(), connection);
        // Last, because it may be due right away, and only a connection that is known can be forgotten again.
        taskScheduler.schedule(
                () -> connection.close(ConnectionEnd.LOGIN_CHECK_DUE),
                taskScheduler.getClock().instant().plus(admission.lifetime()));
    }

    @Override
    public void afterConnectionClosed(WebSocketSession webSocketSession, CloseStatus status) {
        var connection = connectionsBySessionId.remove(webSocketSession.getId());
        if (connection != null) {
            lobbyAudiences.removeConnection(getAdmission(webSocketSession).lobbyId(), connection);
        }
    }

    @Override
    protected void handlePongMessage(WebSocketSession webSocketSession, PongMessage message) {
        var connection = connectionsBySessionId.get(webSocketSession.getId());
        if (connection != null) connection.confirmReachability();
    }

    @Scheduled(fixedDelayString = "${gamehub.lobby.ping-interval}")
    void checkReachability() {
        connectionsBySessionId.values().forEach(LobbyConnection::checkReachability);
    }

    private static Admission getAdmission(WebSocketSession webSocketSession) {
        return (Admission) webSocketSession.getAttributes().get(LobbyHandshake.ADMISSION);
    }
}
