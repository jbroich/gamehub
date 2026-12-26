package dev.gamehub.lobby.live;

import dev.gamehub.lobby.live.LobbyHandshake.Admission;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ScheduledFuture;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.AbstractWebSocketHandler;

/** Spring calls this for every connection. Messages from the browser are ignored, commands go through REST (ADR 006). */
@Component
class LobbyWebSocketHandler extends AbstractWebSocketHandler {

    /** @param loginCheck closes the connection once the login has to be checked again */
    private record OpenConnection(LobbyConnection lobbyConnection, ScheduledFuture<?> loginCheck) {}

    private final LobbyAudiences lobbyAudiences;
    private final TaskScheduler taskScheduler;
    private final Map<String, OpenConnection> openConnectionsBySessionId = new ConcurrentHashMap<>();

    LobbyWebSocketHandler(LobbyAudiences lobbyAudiences, TaskScheduler taskScheduler) {
        this.lobbyAudiences = lobbyAudiences;
        this.taskScheduler = taskScheduler;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession webSocketSession) {
        var admission = getAdmission(webSocketSession);
        var connection = new LobbyConnection(admission.userId(), webSocketSession, lobbyAudiences.getExecutor());
        var loginCheck = taskScheduler.schedule(
                () -> connection.close(ConnectionEnd.LOGIN_CHECK_DUE),
                taskScheduler.getClock().instant().plus(admission.lifetime()));
        openConnectionsBySessionId.put(webSocketSession.getId(), new OpenConnection(connection, loginCheck));
        lobbyAudiences.addConnection(admission.lobbyId(), connection);
    }

    @Override
    public void afterConnectionClosed(WebSocketSession webSocketSession, CloseStatus status) {
        var openConnection = openConnectionsBySessionId.remove(webSocketSession.getId());
        if (openConnection == null) return;
        openConnection.loginCheck().cancel(false);
        lobbyAudiences.removeConnection(getAdmission(webSocketSession).lobbyId(), openConnection.lobbyConnection());
    }

    private static Admission getAdmission(WebSocketSession webSocketSession) {
        return (Admission) webSocketSession.getAttributes().get(LobbyHandshake.ADMISSION);
    }
}
