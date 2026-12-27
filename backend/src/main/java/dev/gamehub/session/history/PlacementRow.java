package dev.gamehub.session.history;

import java.time.Instant;
import java.util.UUID;

/** One player of one session. Spring Data fills it from the query. */
public interface PlacementRow {

    UUID getSessionId();

    UUID getGameId();

    Instant getEndedAt();

    /** Null once the player deleted their account. */
    UUID getUserId();

    int getPlacement();

    /** Null if the game reported none. */
    String[] getAchievements();
}
