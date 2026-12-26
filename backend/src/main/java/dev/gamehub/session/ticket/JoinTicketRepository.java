package dev.gamehub.session.ticket;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface JoinTicketRepository extends Repository<JoinTicket, String> {

    JoinTicket save(JoinTicket ticket);

    Optional<JoinTicket> findByTokenHash(String tokenHash);

    /**
     * Checks and uses up a code in one step, so that it works only once, however many attempts arrive together. Returns
     * how many codes it found, which is one or none.
     */
    @Modifying
    @Query("""
            update JoinTicket ticket set ticket.usedAt = :now
            where ticket.tokenHash = :tokenHash and ticket.sessionId = :sessionId
                and ticket.usedAt is null and ticket.expiresAt > :now""")
    int markUsed(String tokenHash, UUID sessionId, Instant now);

    @Modifying
    @Query("delete from JoinTicket ticket where ticket.sessionId = :sessionId and ticket.playerId = :playerId")
    void deleteByPlayer(UUID sessionId, String playerId);

    @Modifying
    @Query("delete from JoinTicket ticket where ticket.sessionId = :sessionId")
    void deleteBySession(UUID sessionId);

    @Modifying
    @Query(nativeQuery = true, value = """
            delete from session.join_ticket ticket
            using session.session_participant participant
            where participant.user_id = :userId
                and participant.session_id = ticket.session_id and participant.player_id = ticket.player_id""")
    void deleteByUser(UUID userId);
}
