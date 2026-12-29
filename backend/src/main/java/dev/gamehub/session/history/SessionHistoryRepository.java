package dev.gamehub.session.history;

import dev.gamehub.session.lifecycle.GameSession;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

/** Reads many sessions at once, without loading them as entities. */
public interface SessionHistoryRepository extends Repository<GameSession, UUID> {

    /**
     * Results of whole sessions and of single rounds, in which it does not matter how the session ended. The columns are
     * named after {@link PlacementRow}.
     */
    String PLACEMENTS = """
            select * from (
                select session.id as "sessionId", 0 as "roundNumber", session.game_id as "gameId",
                    session.ended_at as "endedAt", participant.user_id as "userId",
                    participant.placement as "placement", participant.achievements as "achievements"
                from session.game_session session
                join session.session_participant participant on participant.session_id = session.id
                where session.status = 'COMPLETED' and participant.placement is not null
                    and participant.joined_at is not null
                union all
                select session.id, round.number, session.game_id, round.ended_at, participant.user_id,
                    result.placement, result.achievements
                from session.session_round round
                join session.game_session session on session.id = round.session_id
                join session.round_result result on result.round_id = round.id
                join session.session_participant participant
                    on participant.session_id = session.id and participant.player_id = result.player_id
                where participant.joined_at is not null
            ) played
            """;

    /**
     * The IDs make the order certain if two sessions ended at the same moment. The result comes after all rounds. Begins
     * with an empty line, because Java removes spaces at the beginning.
     */
    String OLDEST_FIRST = """

            order by played."endedAt", played."sessionId", played."roundNumber" = 0, played."roundNumber"
            """;

    @Query(nativeQuery = true, value = PLACEMENTS + "where played.\"endedAt\" >= :since" + OLDEST_FIRST)
    List<PlacementRow> findPlacements(Instant since);

    /** Of everybody who was in a session with this player. */
    @Query(nativeQuery = true, value = PLACEMENTS + """
            where played."sessionId" in (
                select own.session_id from session.session_participant own
                where own.user_id = :userId and own.joined_at is not null)""" + OLDEST_FIRST)
    List<PlacementRow> findPlacementsWith(UUID userId);
}
