package dev.gamehub.session;

import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * A session as the members of its lobby see it.
 *
 * @param endReason null unless the session ended without a result
 * @param abortReason untrusted text of the game, null unless the game ended the session without a result
 * @param rounds how many rounds the game has reported so far, 0 for most games
 * @param joinable whether members of the lobby who do not take part yet can still join
 * @param results of the whole session or of the last round, the best placement first. Empty if there is none yet.
 */
public record SessionDetails(
        UUID id,
        SessionStatus status,
        @Nullable EndReason endReason,
        @Nullable String abortReason,
        int rounds,
        boolean joinable,
        List<ParticipantResult> results) {

    /**
     * @param userId null once the player deleted their account
     * @param displayName as it was at the start, null once the player deleted their account
     * @param placement alone decides who won, 1 is the best. Several participants can share one.
     * @param score null if the game has none
     * @param finished false if the player left early or never joined
     */
    public record ParticipantResult(
            @Nullable UUID userId,
            @Nullable String displayName,
            int placement,
            @Nullable Long score,
            boolean finished) {}
}
