package dev.gamehub.session.lifecycle;

import dev.gamehub.session.SessionDetails;
import dev.gamehub.session.SessionDetails.ParticipantResult;
import dev.gamehub.session.SessionStatus;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

/** Describes sessions for the members of a lobby. They never see the player IDs, which belong to the game. */
public final class SessionDescriber {

    private SessionDescriber() {}

    public static SessionDetails describeSession(GameSession session) {
        return new SessionDetails(
                session.getId(),
                session.getStatus(),
                session.getEndReason(),
                session.getAbortReason(),
                describeResults(session));
    }

    private static List<ParticipantResult> describeResults(GameSession session) {
        if (session.getStatus() != SessionStatus.COMPLETED) return List.of();
        return session.getParticipants().entrySet().stream()
                // By the player ID within the same placement, so that the order is always the same.
                .sorted(Comparator.comparing((Map.Entry<String, Participant> participant) ->
                                participant.getValue().getResult().placement())
                        .thenComparing(Map.Entry::getKey))
                .map(participant -> describeResult(participant.getValue()))
                .toList();
    }

    private static ParticipantResult describeResult(Participant participant) {
        var result = participant.getResult();
        return new ParticipantResult(
                participant.getUserId(),
                participant.getDisplayName(),
                result.placement(),
                result.score(),
                result.finished());
    }
}
