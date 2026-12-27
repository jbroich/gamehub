package dev.gamehub.session.history;

import dev.gamehub.session.lifecycle.GameSession;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

/** Reads many sessions at once, without loading them as entities. */
public interface SessionHistoryRepository extends Repository<GameSession, UUID> {

    @Query(nativeQuery = true, value = """
            select session.id as "sessionId", session.game_id as "gameId", participant.user_id as "userId",
                participant.placement as "placement"
            from session.game_session session
            join session.session_participant participant on participant.session_id = session.id
            where session.status = 'COMPLETED' and session.ended_at >= :since and participant.joined_at is not null""")
    List<PlacementRow> findPlacements(Instant since);
}
