package dev.gamehub.lobby.state;

import dev.gamehub.session.GameSessions;
import dev.gamehub.user.UserDirectory;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Loads lobbies in order to change them. Only works within a transaction, which releases the locks at its end.
 *
 * <p>Whoever needs several locks takes them in this order, so that no two requests wait for each other:
 *
 * <ol>
 *   <li>players in the order of their IDs: one to join, create or leave a lobby, to join a running game, to delete the account or to be removed by
 *       the host, and all members to start a game
 *   <li>sessions in the order of their IDs, see {@link GameSessions}
 *   <li>lobbies in the order of their IDs, all at once
 * </ol>
 *
 * Whoever holds a lobby must not wait for a player or a session anymore. So every session that the caller wants to
 * change has to be found and locked before the lobby. That works because of the players: while one is locked, nobody
 * can put them into a lobby, and no session starts with them. Otherwise, a session could start between the search for it
 * and the lock of the lobby, and a removed or deleted player would still be in it.
 *
 * <p>A start only creates a session, which nobody else can know yet. So it needs no lock on a session.
 */
@Component
public class LobbyLocks {

    private final LobbyRepository lobbyRepository;
    private final UserDirectory userDirectory;

    LobbyLocks(LobbyRepository lobbyRepository, UserDirectory userDirectory) {
        this.lobbyRepository = lobbyRepository;
        this.userDirectory = userDirectory;
    }

    /** Returns the user ID. */
    public UUID lockPlayer(String keycloakSubject) {
        lobbyRepository.lockPlayer(userDirectory.getUserId(keycloakSubject));
        // Asks again, because the account may have been deleted while this request was waiting.
        return userDirectory.getUserId(keycloakSubject);
    }

    public void lockPlayer(UUID userId) {
        lobbyRepository.lockPlayer(userId);
    }

    /** Returns the user IDs of all members at this moment. Until the lobby is locked too, others can still join. */
    public List<UUID> lockMembers(UUID lobbyId) {
        var userIds = lobbyRepository.findMemberIds(lobbyId);
        userIds.forEach(lobbyRepository::lockPlayer);
        return userIds;
    }

    public Optional<Lobby> lockLobby(UUID lobbyId) {
        return lobbyRepository.findByIdsForUpdate(List.of(lobbyId)).stream().findFirst();
    }

    /** Refuses with {@code LOBBY_NOT_FOUND} if the player is not a member. */
    public Lobby lockLobbyOfMember(UUID lobbyId, UUID userId) {
        return lockLobby(lobbyId)
                .filter(lobby -> lobby.hasMember(userId))
                .orElseThrow(LobbyProblems::createLobbyNotFound);
    }

    /** Like {@link #lockLobbyOfMember}. Refuses with {@code NOT_THE_HOST} if the player is only a member. */
    public Lobby lockLobbyOfHost(UUID lobbyId, UUID userId) {
        var lobby = lockLobbyOfMember(lobbyId, userId);
        if (!lobby.isHost(userId)) throw LobbyProblems.createNotTheHost();
        return lobby;
    }
}
