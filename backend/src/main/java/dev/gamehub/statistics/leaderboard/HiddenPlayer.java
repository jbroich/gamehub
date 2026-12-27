package dev.gamehub.statistics.leaderboard;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;

/** Somebody who does not want to be in the leaderboards. */
@Entity
@Table(schema = "statistics", name = "hidden_player")
class HiddenPlayer {

    @Id
    private UUID userId;

    protected HiddenPlayer() {}

    UUID getUserId() {
        return userId;
    }
}
