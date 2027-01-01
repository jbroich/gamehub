package dev.gamehub.user.friend;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Two players who are friends, or one of them has asked the other. */
@Entity
@Table(schema = "user_account", name = "friendship")
class Friendship {

    @Id
    private UUID id;

    private UUID requesterId;
    private UUID addresseeId;
    private Instant requestedAt;

    /** Null as long as it is only a request. */
    private Instant acceptedAt;

    /** The addressee does not want to see the request anymore. */
    private Instant declinedAt;

    protected Friendship() {}

    boolean isAccepted() {
        return acceptedAt != null;
    }

    boolean isDeclined() {
        return declinedAt != null;
    }

    boolean isRequestedBy(UUID userId) {
        return requesterId.equals(userId);
    }

    UUID getOtherUserId(UUID userId) {
        return isRequestedBy(userId) ? addresseeId : requesterId;
    }
}
