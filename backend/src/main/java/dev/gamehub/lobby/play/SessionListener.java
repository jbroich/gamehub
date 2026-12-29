package dev.gamehub.lobby.play;

import dev.gamehub.lobby.state.LobbyLocks;
import dev.gamehub.session.RoundCompleted;
import dev.gamehub.session.SessionEnded;
import dev.gamehub.session.SessionReady;
import java.time.Clock;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Keeps a lobby in line with its session. The module {@code session} publishes the events within the transaction that
 * changes the session, and Spring calls the methods below right then. So both change together or not at all.
 */
@Component
class SessionListener {

    private final LobbyLocks lobbyLocks;
    private final Clock clock;

    SessionListener(LobbyLocks lobbyLocks, Clock clock) {
        this.lobbyLocks = lobbyLocks;
        this.clock = clock;
    }

    @EventListener
    void showThatTheGameIsReady(SessionReady event) {
        lobbyLocks.lockLobby(event.lobbyId()).ifPresent(lobby -> lobby.recordGameProgress(clock.instant()));
    }

    @EventListener
    void showTheRound(RoundCompleted event) {
        lobbyLocks.lockLobby(event.lobbyId()).ifPresent(lobby -> lobby.recordGameProgress(clock.instant()));
    }

    @EventListener
    void openLobby(SessionEnded event) {
        lobbyLocks.lockLobby(event.lobbyId()).ifPresent(lobby -> lobby.endGame(clock.instant()));
    }
}
