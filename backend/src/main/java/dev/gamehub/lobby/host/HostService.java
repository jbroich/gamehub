package dev.gamehub.lobby.host;

import dev.gamehub.lobby.state.Lobby;
import dev.gamehub.lobby.state.LobbyExit;
import dev.gamehub.lobby.state.LobbyLocks;
import dev.gamehub.lobby.state.LobbyVisibility;
import dev.gamehub.registry.GameDirectory;
import dev.gamehub.session.GameSessions;
import dev.gamehub.user.UserDirectory;
import java.time.Clock;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** What only the host of a lobby can do. */
@Service
class HostService {

    private final LobbyLocks lobbyLocks;
    private final LobbyExit lobbyExit;
    private final GameSessions gameSessions;
    private final GameDirectory gameDirectory;
    private final UserDirectory userDirectory;
    private final Clock clock;

    HostService(
            LobbyLocks lobbyLocks,
            LobbyExit lobbyExit,
            GameSessions gameSessions,
            GameDirectory gameDirectory,
            UserDirectory userDirectory,
            Clock clock) {
        this.lobbyLocks = lobbyLocks;
        this.lobbyExit = lobbyExit;
        this.gameSessions = gameSessions;
        this.gameDirectory = gameDirectory;
        this.userDirectory = userDirectory;
        this.clock = clock;
    }

    /** Whoever is removed cannot enter the running game anymore either, but stays in its result. */
    @Transactional
    void removeMember(String keycloakSubject, UUID lobbyId, UUID userId) {
        // In the order that LobbyLocks explains.
        lobbyLocks.lockPlayer(userId);
        gameSessions.lockActiveSession(lobbyId);
        var lobby = lockLobbyOfHost(keycloakSubject, lobbyId);
        if (lobby.isHost(userId)) {
            // Hosts do not lock themselves out, this is the same as leaving.
            lobbyExit.leaveLobby(lobby, userId);
        } else {
            lobby.removeMember(userId, clock.instant());
            gameSessions.revokeAccess(lobbyId, userId);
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

    /** Whoever is in the lobby stays there, and the invite code keeps working. */
    @Transactional
    void changeVisibility(String keycloakSubject, UUID lobbyId, LobbyVisibility visibility) {
        lockLobbyOfHost(keycloakSubject, lobbyId).changeVisibility(visibility, clock.instant());
    }

    private Lobby lockLobbyOfHost(String keycloakSubject, UUID lobbyId) {
        return lobbyLocks.lockLobbyOfHost(lobbyId, userDirectory.getUserId(keycloakSubject));
    }
}
