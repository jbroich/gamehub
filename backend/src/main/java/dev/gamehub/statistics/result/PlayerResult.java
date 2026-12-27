package dev.gamehub.statistics.result;

import dev.gamehub.session.CompletedSession;
import dev.gamehub.session.CompletedSession.PlacedPlayer;
import java.time.Instant;
import java.util.UUID;

/**
 * How one player did in one session.
 *
 * @param beatenPlayers opponents with a worse placement. Those without an account count as well, because they were
 *     beaten all the same.
 */
public record PlayerResult(UUID sessionId, UUID gameId, Instant endedAt, int placement, int beatenPlayers) {

    public static PlayerResult describe(CompletedSession session, PlacedPlayer player) {
        var beatenPlayers = (int) session.players().stream()
                .filter(opponent -> opponent.placement() > player.placement())
                .count();
        return new PlayerResult(
                session.sessionId(), session.gameId(), session.endedAt(), player.placement(), beatenPlayers);
    }

    /** Alone, there is nobody to compare with. */
    public static boolean isCounted(CompletedSession session) {
        return session.players().size() >= 2;
    }

    /** Not if everybody shares the first place, for example in a game that is won together. */
    public boolean isWin() {
        return placement == 1 && beatenPlayers > 0;
    }
}
