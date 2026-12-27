package dev.gamehub.statistics.leaderboard;

import dev.gamehub.session.CompletedSession;
import dev.gamehub.statistics.result.PlayerResult;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Adds up what players achieved. For each opponent they beat, they get a point, so a win against many counts more than
 * one against a single player, and a second place is worth something as well.
 */
class Standings {

    /**
     * @param points one for each opponent with a worse placement
     * @param wins first places, unless everybody shares them
     * @param sessions how often they played
     */
    record Standing(UUID userId, int points, int wins, int sessions) {

        /** From the best to the worst. Whoever needed fewer sessions is ahead of others who are otherwise equal. */
        static final Comparator<Standing> BEST_FIRST = Comparator.comparingInt(Standing::points)
                .thenComparingInt(Standing::wins)
                .reversed()
                .thenComparingInt(Standing::sessions);

        private Standing add(Standing other) {
            return new Standing(userId, points + other.points, wins + other.wins, sessions + other.sessions);
        }
    }

    private Standings() {}

    static List<Standing> calculate(List<CompletedSession> sessions) {
        Map<UUID, Standing> standingsByUserId = new HashMap<>();
        for (var session : sessions) {
            if (!PlayerResult.isCounted(session)) continue;
            for (var player : session.players()) {
                if (player.userId() == null) continue;
                var result = PlayerResult.describe(session, player);
                var standing = new Standing(player.userId(), result.beatenPlayers(), result.isWin() ? 1 : 0, 1);
                standingsByUserId.merge(player.userId(), standing, Standing::add);
            }
        }
        return standingsByUserId.values().stream().sorted(Standing.BEST_FIRST).toList();
    }
}
