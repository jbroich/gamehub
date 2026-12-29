package dev.gamehub.session.lifecycle;

import dev.gamehub.session.SessionDetails;
import dev.gamehub.session.SessionDetails.ParticipantResult;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Describes sessions for the members of a lobby. They never see the player IDs, which belong to the game. */
@Component
public class SessionDescriber {

    private final GameRoundRepository roundRepository;

    SessionDescriber(GameRoundRepository roundRepository) {
        this.roundRepository = roundRepository;
    }

    public SessionDetails describeSession(GameSession session) {
        return new SessionDetails(
                session.getId(),
                session.getStatus(),
                session.getEndReason(),
                session.getAbortReason(),
                roundRepository.countBySessionId(session.getId()),
                describeResults(session, findLatestResults(session)));
    }

    private Map<String, PlayerResult> findLatestResults(GameSession session) {
        if (session.findResult().orElse(null) instanceof GameResult.Completed completed) {
            return completed.resultsByPlayerId();
        }
        return roundRepository
                .findFirstBySessionIdOrderByEndedAtDescNumberDesc(session.getId())
                .map(GameRound::getResults)
                .orElse(Map.of());
    }

    private static List<ParticipantResult> describeResults(
            GameSession session, Map<String, PlayerResult> resultsByPlayerId) {
        return resultsByPlayerId.entrySet().stream()
                // By the player ID within the same placement, so that the order is always the same.
                .sorted(Comparator.comparing((Map.Entry<String, PlayerResult> result) ->
                                result.getValue().placement())
                        .thenComparing(Map.Entry::getKey))
                .map(result -> describeResult(session.getParticipants().get(result.getKey()), result.getValue()))
                .toList();
    }

    private static ParticipantResult describeResult(Participant participant, PlayerResult result) {
        return new ParticipantResult(
                participant.getUserId(),
                participant.getDisplayName(),
                result.placement(),
                result.score(),
                result.finished());
    }
}
