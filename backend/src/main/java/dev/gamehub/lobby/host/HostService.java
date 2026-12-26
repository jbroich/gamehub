package dev.gamehub.lobby.host;

import dev.gamehub.lobby.state.Lobby;
import dev.gamehub.lobby.state.LobbyLocks;
import dev.gamehub.platform.ProblemException;
import dev.gamehub.registry.GameDirectory;
import dev.gamehub.user.UserDirectory;
import java.time.Clock;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** What only the host of a lobby can do. */
@Service
class HostService {

    private final LobbyLocks lobbyLocks;
    private final GameDirectory gameDirectory;
    private final UserDirectory userDirectory;
    private final Clock clock;

    HostService(LobbyLocks lobbyLocks, GameDirectory gameDirectory, UserDirectory userDirectory, Clock clock) {
        this.lobbyLocks = lobbyLocks;
        this.gameDirectory = gameDirectory;
        this.userDirectory = userDirectory;
        this.clock = clock;
    }

    @Transactional
    void removeMember(String keycloakSubject, UUID lobbyId, UUID userId) {
        var lobby = lockLobbyOfHost(keycloakSubject, lobbyId);
        if (lobby.isHost(userId)) {
            // Hosts do not lock themselves out, this is the same as leaving.
            lobby.leave(userId, clock.instant());
        } else {
            lobby.removeMember(userId, clock.instant());
        }
    }

    @Transactional
    void handOverHost(String keycloakSubject, UUID lobbyId, UUID newHostUserId) {
        lockLobbyOfHost(keycloakSubject, lobbyId).handOverHost(newHostUserId, clock.instant());
    }

    @Transactional
    void changeGame(String keycloakSubject, UUID lobbyId, String gameSlug) {
        var lobby = lockLobbyOfHost(keycloakSubject, lobbyId);
        var game = gameDirectory.getPlayableGame(gameSlug);
        lobby.changeGame(game.id(), game.maxPlayers(), clock.instant());
    }

    private Lobby lockLobbyOfHost(String keycloakSubject, UUID lobbyId) {
        var userId = userDirectory.getUserId(keycloakSubject);
        var lobby = lobbyLocks.lockLobbyOfMember(lobbyId, userId);
        if (!lobby.isHost(userId)) {
            throw new ProblemException(HttpStatus.FORBIDDEN, "NOT_THE_HOST", "Only the host can do this");
        }
        return lobby;
    }
}
