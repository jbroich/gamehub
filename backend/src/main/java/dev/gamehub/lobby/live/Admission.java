package dev.gamehub.lobby.live;

import java.time.Duration;
import java.util.UUID;
import org.springframework.web.socket.WebSocketSession;

/**
 * Who may connect. The handshake decides it and the connection remembers it.
 *
 * @param lifetime how long the login is certain, see ADR 020
 */
record Admission(UUID userId, Duration lifetime) {

    /** Under which name a connection remembers it. */
    static final String ATTRIBUTE = Admission.class.getName();

    static Admission read(WebSocketSession webSocketSession) {
        return (Admission) webSocketSession.getAttributes().get(ATTRIBUTE);
    }
}
