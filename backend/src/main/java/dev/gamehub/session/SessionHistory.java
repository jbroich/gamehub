package dev.gamehub.session;

import dev.gamehub.session.CompletedSession.PlacedPlayer;
import dev.gamehub.session.history.PlacementRow;
import dev.gamehub.session.history.SessionHistoryRepository;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** What other modules may know about sessions that are over. */
@Component
public class SessionHistory {

    private final SessionHistoryRepository historyRepository;

    SessionHistory(SessionHistoryRepository historyRepository) {
        this.historyRepository = historyRepository;
    }

    /**
     * The oldest first. Sessions without a result are missing, whoever is to blame for that. Rounds are there in any
     * case.
     */
    @Transactional(readOnly = true)
    public List<CompletedSession> findCompletedSessions(Instant since) {
        return groupBySession(historyRepository.findPlacements(since));
    }

    /** Like {@link #findCompletedSessions}, but only those in which this player entered the game. */
    @Transactional(readOnly = true)
    public List<CompletedSession> findCompletedSessionsOf(UUID userId) {
        return groupBySession(historyRepository.findPlacementsWith(userId));
    }

    private static List<CompletedSession> groupBySession(List<PlacementRow> rows) {
        return rows.stream()
                // Keeps the order of the query.
                .collect(Collectors.groupingBy(
                        row -> List.of(row.getSessionId(), row.getRoundNumber()),
                        LinkedHashMap::new,
                        Collectors.toList()))
                .values()
                .stream()
                .map(SessionHistory::describeSession)
                .toList();
    }

    /** @param rows all of the same session or round */
    private static CompletedSession describeSession(List<PlacementRow> rows) {
        var anyRow = rows.getFirst();
        return new CompletedSession(
                anyRow.getSessionId(),
                anyRow.getGameId(),
                anyRow.getEndedAt(),
                rows.stream()
                        .map(row -> new PlacedPlayer(
                                row.getUserId(),
                                row.getPlacement(),
                                row.getAchievements() == null ? Set.of() : Set.of(row.getAchievements())))
                        .toList());
    }
}
