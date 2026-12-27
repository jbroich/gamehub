package dev.gamehub.session.history;

import dev.gamehub.session.lifecycle.GameSession;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

/** Reads many sessions at once, without loading them as entities. */
public interface SessionHistoryRepository extends Repository<GameSession, UUID> {

    /** The columns are named after {@link PlacementRow}. */
    String PLACEMENTS = """
            select session.id as "sessionId", session.game_id as "gameId", session.ended_at as "endedAt",
                participant.user_id as "userId", participant.placement as "placement",
                participant.achievements as "achievements"
            from session.game_session session
            join session.session_participant participant on participant.session_id = session.id
            where session.status = 'COMPLETED' and participant.joined_at is not null
            """;

    /** The ID makes the order certain if two sessions ended at the same moment. */
    String OLDEST_FIRST = " order by session.ended_at, session.id";

    @Query(nativeQuery = true, value = PLACEMENTS + "and session.ended_at >= :since" + OLDEST_FIRST)
    List<PlacementRow> findPlacements(Instant since);

    /** Of everybody who was in a session with this player. */
    @Query(nativeQuery = true, value = PLACEMENTS + """
             and session.id in (
                select own.session_id from session.session_participant own
                where own.user_id = :userId and own.joined_at is not null)""" + OLDEST_FIRST)
    List<PlacementRow> findPlacementsWith(UUID userId);
}
