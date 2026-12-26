package dev.gamehub.session.ticket;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** What the hub remembers about a one-time code: whom it belongs to, but not the code itself. */
@Entity
@Table(schema = "session", name = "join_ticket")
class JoinTicket {

    @Id
    private String tokenHash;

    private UUID sessionId;
    private String playerId;
    private Instant expiresAt;

    /** Null until the game redeemed the code. */
    private Instant usedAt;

    protected JoinTicket() {}

    JoinTicket(OneTimeCode oneTimeCode, UUID sessionId, String playerId, Instant expiresAt) {
        this.tokenHash = oneTimeCode.calculateHash();
        this.sessionId = sessionId;
        this.playerId = playerId;
        this.expiresAt = expiresAt;
    }

    String getPlayerId() {
        return playerId;
    }
}
