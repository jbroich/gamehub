package dev.gamehub.lobby.live;

import dev.gamehub.lobby.state.LobbyChanged;
import dev.gamehub.registry.GameChanged;
import dev.gamehub.user.DisplayNameChanged;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Updates the open pages after everything that changes what they show. Only after the transaction, because before nobody
 * else can see the change.
 */
@Component
class LobbyChangeListener {

    private final LobbyAudiences lobbyAudiences;
    private final LobbySnapshotService snapshotService;

    LobbyChangeListener(LobbyAudiences lobbyAudiences, LobbySnapshotService snapshotService) {
        this.lobbyAudiences = lobbyAudiences;
        this.snapshotService = snapshotService;
    }

    @TransactionalEventListener
    void refreshLobby(LobbyChanged event) {
        lobbyAudiences.refreshLobby(event.lobbyId());
    }

    @TransactionalEventListener
    void refreshLobbyOfPlayer(DisplayNameChanged event) {
        lobbyAudiences
                .getExecutor()
                .execute(() -> snapshotService.findLobbyIdOf(event.userId()).ifPresent(lobbyAudiences::refreshLobby));
    }

    @TransactionalEventListener
    void refreshLobbiesWithGame(GameChanged event) {
        lobbyAudiences
                .getExecutor()
                .execute(() ->
                        snapshotService.findLobbyIdsWithGame(event.gameId()).forEach(lobbyAudiences::refreshLobby));
    }
}
