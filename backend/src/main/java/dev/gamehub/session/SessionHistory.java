package dev.gamehub.session;

import dev.gamehub.session.CompletedSession.PlacedPlayer;
import dev.gamehub.session.history.PlacementRow;
import dev.gamehub.session.history.SessionHistoryRepository;
import java.time.Instant;
import java.util.List;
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

    /** Sessions without a result are missing, whoever is to blame for that. */
    @Transactional(readOnly = true)
    public List<CompletedSession> findCompletedSessions(Instant since) {
        return historyRepository.findPlacements(since).stream()
                .collect(Collectors.groupingBy(PlacementRow::getSessionId))
                .values()
                .stream()
                .map(SessionHistory::describeSession)
                .toList();
    }

    /** @param rows all of the same session */
    private static CompletedSession describeSession(List<PlacementRow> rows) {
        return new CompletedSession(
                rows.getFirst().getGameId(),
                rows.stream()
                        .map(row -> new PlacedPlayer(row.getUserId(), row.getPlacement()))
                        .toList());
    }
}
