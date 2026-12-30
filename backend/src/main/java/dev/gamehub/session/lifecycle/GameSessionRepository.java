package dev.gamehub.session.lifecycle;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface GameSessionRepository extends Repository<GameSession, UUID> {

    GameSession save(GameSession session);

    Optional<GameSession> findById(UUID id);

    /** Waits until nobody else changes the session, and keeps everyone else waiting until the transaction ends. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select session from GameSession session where session.id = :id")
    Optional<GameSession> findByIdForUpdate(UUID id);

    /** Like {@link #findByIdForUpdate}. There is one at most, the database makes sure of that. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select session from GameSession session
            where session.lobbyId = :lobbyId and session.status in (STARTING, RUNNING)""")
    Optional<GameSession> findActiveByLobbyIdForUpdate(UUID lobbyId);

    /** Like {@link #findActiveByLobbyIdForUpdate}, but only to read. */
    @Query("""
            select session from GameSession session
            where session.lobbyId = :lobbyId and session.status in (STARTING, RUNNING)""")
    Optional<GameSession> findActiveByLobbyId(UUID lobbyId);

    @Query("""
            select session from GameSession session
            where session.status in (STARTING, RUNNING) order by session.createdAt""")
    List<GameSession> findAllActive();

    Optional<GameSession> findFirstByLobbyIdOrderByCreatedAtDesc(UUID lobbyId);

    /** The oldest first, so that nobody waits longer than necessary. */
    @Query("""
            select session.id from GameSession session
            where session.resourcesReleasedAt is null order by session.createdAt""")
    List<UUID> findIdsWithResources();

    /**
     * Lets sessions of the same game choose their address one after the other, until the end of the transaction. The
     * lock is only a number that PostgreSQL remembers, because the row of the game belongs to another module.
     */
    @Query(nativeQuery = true, value = """
            select 1 from pg_advisory_xact_lock(hashtextextended(cast(:gameId as text), 0))""")
    int lockAddresses(UUID gameId);

    /** Those of ended sessions as well, as long as their instance may still be there. */
    @Query("""
            select session.addressName from GameSession session
            where session.gameId = :gameId and session.resourcesReleasedAt is null""")
    Set<String> findTakenAddressNames(UUID gameId);

    /** Locks every session the user took part in, always in the same order. */
    @Query(nativeQuery = true, value = """
            select id from session.game_session
            where id in (select session_id from session.session_participant where user_id = :userId)
            order by id
            for update""")
    List<UUID> lockByParticipant(UUID userId);

    @Modifying
    @Query(nativeQuery = true, value = """
            update session.session_participant set user_id = null, display_name = null where user_id = :userId""")
    void anonymizeParticipant(UUID userId);
}
