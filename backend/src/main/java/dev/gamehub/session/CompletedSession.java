package dev.gamehub.session;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * A session with a result, or a single round of a session in which the players played several. Both count the same.
 *
 * @param players everybody who entered the game. Whoever was only in the lobby is missing.
 */
public record CompletedSession(UUID sessionId, UUID gameId, Instant endedAt, List<PlacedPlayer> players) {

    /**
     * @param userId null once the player deleted their account
     * @param placement 1 is the best. Players of a team have the same one.
     * @param achievements IDs that the game reported. Some may not be in its manifest.
     */
    public record PlacedPlayer(@Nullable UUID userId, int placement, Set<String> achievements) {}
}
