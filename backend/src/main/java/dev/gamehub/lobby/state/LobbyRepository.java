package dev.gamehub.lobby.state;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface LobbyRepository extends Repository<Lobby, UUID> {

    Lobby save(Lobby lobby);

    /** Writes all changes so far, which Hibernate otherwise does at the end and in an order of its own. */
    void flush();

    Optional<Lobby> findById(UUID id);

    boolean existsByInviteCode(String inviteCode);

    @Query("select lobby.id from Lobby lobby where lobby.inviteCode = :inviteCode")
    Optional<UUID> findIdByInviteCode(String inviteCode);

    @Query("select lobby.id from Lobby lobby join lobby.members member where key(member) = :userId")
    Optional<UUID> findIdByMember(UUID userId);

    @Query(
            "select key(member) from Lobby lobby join lobby.members member where lobby.id = :lobbyId order by key(member)")
    List<UUID> findMemberIds(UUID lobbyId);

    /** The latest one first, without those that removed this player. */
    @Query("""
            select lobby from Lobby lobby
            where lobby.visibility = dev.gamehub.lobby.state.LobbyVisibility.PUBLIC
                and lobby.status <> dev.gamehub.lobby.state.LobbyStatus.CLOSED
                and :userId not member of lobby.removedUserIds
            order by lobby.createdAt desc""")
    List<Lobby> findPublicLobbies(UUID userId);

    @Query("""
            select key(member) from Lobby lobby join lobby.members member
            where lobby.status = dev.gamehub.lobby.state.LobbyStatus.IN_GAME""")
    List<UUID> findMemberIdsInGame();

    @Query("""
            select lobby.id from Lobby lobby
            where lobby.gameId = :gameId and lobby.status <> dev.gamehub.lobby.state.LobbyStatus.CLOSED""")
    List<UUID> findIdsByGame(UUID gameId);

    @Query("""
            select lobby.id from Lobby lobby
            where lobby.status = dev.gamehub.lobby.state.LobbyStatus.OPEN
                and lobby.lastActivityAt <= :latestActivity""")
    List<UUID> findIdsInactiveSince(Instant latestActivity);

    /**
     * Waits until nobody else changes these lobbies, and keeps everyone else waiting until the end of the transaction.
     * PostgreSQL locks them in the order of the query. As it is always the same, two transactions with the same lobbies
     * never wait for each other.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select lobby from Lobby lobby where lobby.id in :ids order by lobby.id")
    List<Lobby> findByIdsForUpdate(Collection<UUID> ids);

    /**
     * Lets requests of the same player happen one after the other, until the end of the transaction. The lock is only a
     * number that PostgreSQL remembers, because the row of the player belongs to another module.
     */
    @Query(nativeQuery = true, value = """
            select 1 from pg_advisory_xact_lock(hashtextextended(cast(:userId as text), 0))""")
    int lockPlayer(UUID userId);

    @Modifying
    @Query(nativeQuery = true, value = "delete from lobby.removed_player where user_id = :userId")
    void forgetRemovedPlayer(UUID userId);
}
