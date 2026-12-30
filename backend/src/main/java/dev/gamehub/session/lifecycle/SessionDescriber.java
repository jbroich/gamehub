package dev.gamehub.session.lifecycle;

import dev.gamehub.registry.GameDirectory;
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
    private final GameDirectory gameDirectory;

    SessionDescriber(GameRoundRepository roundRepository, GameDirectory gameDirectory) {
        this.roundRepository = roundRepository;
        this.gameDirectory = gameDirectory;
    }

    public SessionDetails describeSession(GameSession session) {
        return new SessionDetails(
                session.getId(),
                session.getStatus(),
                session.getEndReason(),
                session.getAbortReason(),
                roundRepository.countBySessionId(session.getId()),
                isJoinable(session),
                describeResults(session, findLatestResults(session)));
    }

    /** Whoever took part once keeps their place, because they stay in the result. */
    private boolean isJoinable(GameSession session) {
        if (session.isEnded()) return false;
        var version = gameDirectory.getVersion(session.getGameId(), session.getGameVersionId());
        return version.lateJoin() && session.getParticipants().size() < version.maxPlayers();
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
