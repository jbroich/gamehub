package dev.gamehub.statistics.leaderboard;

import dev.gamehub.session.CompletedSession;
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
            // Nobody to compare with.
            if (session.players().size() < 2) continue;
            for (var player : session.players()) {
                if (player.userId() == null) continue;
                var standing = describeSession(session, player);
                standingsByUserId.merge(player.userId(), standing, Standing::add);
            }
        }
        return standingsByUserId.values().stream().sorted(Standing.BEST_FIRST).toList();
    }

    /** Opponents without an account count as well, because they were beaten all the same. */
    private static Standing describeSession(CompletedSession session, CompletedSession.PlacedPlayer player) {
        var beatenPlayers = (int) session.players().stream()
                .filter(opponent -> opponent.placement() > player.placement())
                .count();
        var hasWon = player.placement() == 1 && beatenPlayers > 0;
        return new Standing(player.userId(), beatenPlayers, hasWon ? 1 : 0, 1);
    }
}
