package dev.gamehub.lobby.state;

import dev.gamehub.session.EndReason;
import dev.gamehub.session.GameSessions;
import java.time.Clock;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** The only way out of a lobby for a player who leaves it, whatever the reason. */
@Component
public class LobbyExit {

    private final GameSessions gameSessions;
    private final Clock clock;

    LobbyExit(GameSessions gameSessions, Clock clock) {
        this.gameSessions = gameSessions;
        this.clock = clock;
    }

    /**
     * If nobody is left, the running game ends as well. Otherwise it could go on for hours, and nobody could cancel it
     * anymore. The caller has locked the active session of the lobby and then the lobby, see {@link LobbyLocks}.
     */
    public void leaveLobby(Lobby lobby, UUID userId) {
        lobby.leave(userId, clock.instant());
        // The last player was the host.
        if (lobby.isClosed()) gameSessions.cancelActiveSession(lobby.getId(), EndReason.CANCELLED_BY_HOST);
    }
}
