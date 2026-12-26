package dev.gamehub.lobby.cleanup;

import dev.gamehub.lobby.state.LobbyLocks;
import dev.gamehub.lobby.state.LobbyRepository;
import dev.gamehub.user.AccountDeleted;
import java.time.Clock;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Takes players out of all lobbies when they delete their account. The module {@code user} publishes the event within
 * the transaction that deletes the profile, and Spring calls the method below right then. If it fails, the account
 * stays.
 */
@Component
class AccountDeletionCleanup {

    private final LobbyRepository lobbyRepository;
    private final LobbyLocks lobbyLocks;
    private final Clock clock;

    AccountDeletionCleanup(LobbyRepository lobbyRepository, LobbyLocks lobbyLocks, Clock clock) {
        this.lobbyRepository = lobbyRepository;
        this.lobbyLocks = lobbyLocks;
        this.clock = clock;
    }

    /** Closed lobbies need no change, because they have forgotten everyone already. */
    @EventListener
    void removeReferences(AccountDeleted event) {
        var userId = event.userId();
        lobbyRepository.lockPlayer(userId);
        lobbyRepository
                .findIdByMember(userId)
                .flatMap(lobbyLocks::lockLobby)
                .filter(lobby -> lobby.hasMember(userId))
                .ifPresent(lobby -> lobby.leave(userId, clock.instant()));
        // Last, because until then the host could still have removed the player.
        lobbyRepository.forgetRemovedPlayer(userId);
    }
}
