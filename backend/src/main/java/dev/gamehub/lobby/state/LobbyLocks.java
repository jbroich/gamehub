package dev.gamehub.lobby.state;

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
 *   <li>the player, but only to join or create a lobby or to delete the account
 *   <li>all lobbies at once
 * </ol>
 *
 * While a player is locked, others can only take them out of a lobby, but nobody can put them into one.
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

    public Optional<Lobby> lockLobby(UUID lobbyId) {
        return lobbyRepository.findByIdsForUpdate(List.of(lobbyId)).stream().findFirst();
    }

    /** Refuses with {@code LOBBY_NOT_FOUND} if the player is not a member. */
    public Lobby lockLobbyOfMember(UUID lobbyId, UUID userId) {
        return lockLobby(lobbyId)
                .filter(lobby -> lobby.hasMember(userId))
                .orElseThrow(LobbyProblems::createLobbyNotFound);
    }
}
