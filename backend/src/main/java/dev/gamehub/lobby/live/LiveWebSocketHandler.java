package dev.gamehub.lobby.live;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.PongMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.AbstractWebSocketHandler;

/**
 * What all connections have in common: how long they last, and how the hub notices that nobody is there anymore.
 * Messages from the browser are ignored, commands go through REST (ADR 006).
 */
abstract class LiveWebSocketHandler extends AbstractWebSocketHandler {

    private final Executor executor;
    private final TaskScheduler taskScheduler;
    private final Map<String, LiveConnection> connectionsBySessionId = new ConcurrentHashMap<>();

    LiveWebSocketHandler(Executor executor, TaskScheduler taskScheduler) {
        this.executor = executor;
        this.taskScheduler = taskScheduler;
    }

    abstract void addConnection(WebSocketSession webSocketSession, LiveConnection connection);

    abstract void removeConnection(WebSocketSession webSocketSession, LiveConnection connection);

    @Override
    public void afterConnectionEstablished(WebSocketSession webSocketSession) {
        var admission = Admission.read(webSocketSession);
        var connection = new LiveConnection(admission.userId(), webSocketSession, executor);
        connectionsBySessionId.put(webSocketSession.getId(), connection);
        addConnection(webSocketSession, connection);
        // Last, because it may be due right away, and only a connection that is known can be forgotten again.
        taskScheduler.schedule(
                () -> connection.close(ConnectionEnd.LOGIN_CHECK_DUE),
                taskScheduler.getClock().instant().plus(admission.lifetime()));
    }

    @Override
    public void afterConnectionClosed(WebSocketSession webSocketSession, CloseStatus status) {
        var connection = connectionsBySessionId.remove(webSocketSession.getId());
        if (connection != null) removeConnection(webSocketSession, connection);
    }

    @Override
    protected void handlePongMessage(WebSocketSession webSocketSession, PongMessage message) {
        var connection = connectionsBySessionId.get(webSocketSession.getId());
        if (connection != null) connection.confirmReachability();
    }

    @Scheduled(fixedDelayString = "${gamehub.lobby.ping-interval}")
    void checkReachability() {
        connectionsBySessionId.values().forEach(LiveConnection::checkReachability);
    }
}
