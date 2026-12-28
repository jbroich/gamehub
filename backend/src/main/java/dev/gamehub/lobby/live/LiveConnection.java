package dev.gamehub.lobby.live;

import java.io.IOException;
import java.util.UUID;
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.PingMessage;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

/**
 * One open page of a player. Sends in the background, so that a slow connection does not keep the others waiting. Every
 * message contains the whole lobby, so only the newest one matters and older ones may be skipped.
 */
class LiveConnection {

    private static final Logger log = LoggerFactory.getLogger(LiveConnection.class);

    private final UUID userId;
    private final WebSocketSession webSocketSession;
    private final AtomicReference<TextMessage> nextMessage = new AtomicReference<>();
    private final AtomicReference<CloseStatus> requestedClosing = new AtomicReference<>();
    private final AtomicBoolean isPingDue = new AtomicBoolean();
    private final AtomicBoolean isWaitingForPong = new AtomicBoolean();
    private final RepeatableTask sending;

    LiveConnection(UUID userId, WebSocketSession webSocketSession, Executor executor) {
        this.userId = userId;
        this.webSocketSession = webSocketSession;
        this.sending = new RepeatableTask(executor, this::sendNext);
    }

    UUID getUserId() {
        return userId;
    }

    void sendText(String text) {
        nextMessage.set(new TextMessage(text));
        sending.requestRun();
    }

    void close(CloseStatus reason) {
        requestedClosing.compareAndSet(null, reason);
        sending.requestRun();
    }

    /**
     * Has to be called regularly. If a network disappears, nobody ends the connection, so whoever did not answer the
     * previous ping is gone. Browsers answer on their own.
     */
    void checkReachability() {
        if (isWaitingForPong.getAndSet(true)) {
            close(ConnectionEnd.UNREACHABLE);
        } else {
            isPingDue.set(true);
            sending.requestRun();
        }
    }

    void confirmReachability() {
        isWaitingForPong.set(false);
    }

    private void sendNext() {
        try {
            var message = nextMessage.getAndSet(null);
            if (message != null && webSocketSession.isOpen()) webSocketSession.sendMessage(message);
            if (isPingDue.getAndSet(false) && webSocketSession.isOpen())
                webSocketSession.sendMessage(new PingMessage());
            var closing = requestedClosing.get();
            if (closing != null) webSocketSession.close(closing);
        } catch (IOException exception) {
            // The player is gone. Tomcat then reports the end of the connection.
            log.debug("Could not reach a player: {}", exception.getMessage());
        } catch (IllegalStateException exception) {
            // The player left between the question whether the connection is open and the message.
            if (webSocketSession.isOpen()) throw exception;
        }
    }
}
