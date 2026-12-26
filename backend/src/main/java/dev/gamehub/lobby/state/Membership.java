package dev.gamehub.lobby.state;

import jakarta.persistence.Embeddable;
import java.time.Instant;

/**
 * What a lobby knows about one of its members, apart from who it is.
 *
 * @param ready what the member has set, which does not matter as long as they are the host
 * @param joinedAt decides who becomes host next
 */
@Embeddable
record Membership(boolean ready, Instant joinedAt) {

    Membership withReady(boolean newReady) {
        return new Membership(newReady, joinedAt);
    }
}
