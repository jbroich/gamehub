package dev.gamehub.lobby.cleanup;

import dev.gamehub.lobby.state.LobbyExit;
import dev.gamehub.lobby.state.LobbyLocks;
import dev.gamehub.lobby.state.LobbyRepository;
import dev.gamehub.session.GameSessions;
import dev.gamehub.user.AccountDeleted;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Takes players out of all lobbies when they delete their account. The module {@code user} publishes the event within
 * the transaction that deletes the profile, and Spring calls the methods below right then. If it fails, the account
 * stays.
 */
@Component
class AccountDeletionCleanup {

    private final LobbyRepository lobbyRepository;
    private final LobbyLocks lobbyLocks;
    private final LobbyExit lobbyExit;
    private final GameSessions gameSessions;

    AccountDeletionCleanup(
            LobbyRepository lobbyRepository, LobbyLocks lobbyLocks, LobbyExit lobbyExit, GameSessions gameSessions) {
        this.lobbyRepository = lobbyRepository;
        this.lobbyLocks = lobbyLocks;
        this.lobbyExit = lobbyExit;
        this.gameSessions = gameSessions;
    }

    /** First of all listeners, so that no session starts with the player anymore. See {@link LobbyLocks}. */
    @EventListener
    @Order(1)
    void lockPlayer(AccountDeleted event) {
        lobbyRepository.lockPlayer(event.userId());
    }

    /**
     * After the module {@code session} (2) has removed its references, because sessions are locked before lobbies.
     * Closed lobbies need no change, because they have forgotten everyone already.
     */
    @EventListener
    @Order(3)
    void removeReferences(AccountDeleted event) {
        var userId = event.userId();
        var lobbyId = lobbyRepository.findIdByMember(userId);
        // The player may be the last one here without taking part in the game.
        lobbyId.ifPresent(gameSessions::lockActiveSession);
        lobbyId.flatMap(lobbyLocks::lockLobby)
                .filter(lobby -> lobby.hasMember(userId))
                .ifPresent(lobby -> lobbyExit.leaveLobby(lobby, userId));
        // Last, because until then the host could still have removed the player.
        lobbyRepository.forgetRemovedPlayer(userId);
    }
}
