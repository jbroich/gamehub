package dev.gamehub.lobby.play;

import dev.gamehub.lobby.state.LobbyLocks;
import dev.gamehub.lobby.state.LobbyProblems;
import dev.gamehub.registry.GameDirectory;
import dev.gamehub.session.EndReason;
import dev.gamehub.session.GameSessions;
import dev.gamehub.session.SessionProblems;
import dev.gamehub.session.StartedSession;
import dev.gamehub.user.UserDirectory;
import java.time.Clock;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/** Starts the game of a lobby and cancels it. */
@Service
class PlayService {

    private static final int MAX_START_ATTEMPTS = 3;

    private final LobbyLocks lobbyLocks;
    private final GameSessions gameSessions;
    private final GameDirectory gameDirectory;
    private final UserDirectory userDirectory;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    PlayService(
            LobbyLocks lobbyLocks,
            GameSessions gameSessions,
            GameDirectory gameDirectory,
            UserDirectory userDirectory,
            TransactionTemplate transactionTemplate,
            Clock clock) {
        this.lobbyLocks = lobbyLocks;
        this.gameSessions = gameSessions;
        this.gameDirectory = gameDirectory;
        this.userDirectory = userDirectory;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock;
    }

    /** If the game is already starting or running, for example after a double click, returns that session. */
    StartedSession startGame(String keycloakSubject, UUID lobbyId) {
        // Between two transactions, because it may ask an image registry.
        transactionTemplate
                .execute(transaction -> findGameToStart(keycloakSubject, lobbyId))
                .ifPresent(gameDirectory::updateGame);
        for (var attempt = 0; attempt < MAX_START_ATTEMPTS; attempt++) {
            // Each attempt is a transaction of its own, because only its end releases the locks.
            var startedSession =
                    transactionTemplate.execute(transaction -> startGameUnlessSomebodyJoins(keycloakSubject, lobbyId));
            if (startedSession.isPresent()) return startedSession.get();
        }
        throw LobbyProblems.createLobbyNotReady("Players are still joining.");
    }

    /** Returns nothing if the game is already starting or running. Only the host may make the hub look for an update. */
    private Optional<UUID> findGameToStart(String keycloakSubject, UUID lobbyId) {
        var lobby = lobbyLocks.lockLobbyOfHost(lobbyId, userDirectory.getUserId(keycloakSubject));
        return lobby.isInGame() ? Optional.empty() : Optional.of(lobby.getGameId());
    }

    /** Returns nothing if somebody joined between the locks on the members and the one on the lobby. */
    private Optional<StartedSession> startGameUnlessSomebodyJoins(String keycloakSubject, UUID lobbyId) {
        var userId = userDirectory.getUserId(keycloakSubject);
        var lockedUserIds = lobbyLocks.lockMembers(lobbyId);
        var lobby = lobbyLocks.lockLobbyOfHost(lobbyId, userId);
        if (lobby.isInGame()) return gameSessions.findActiveSession(lobbyId);
        var memberIds = lobby.getUserIdsByJoining();
        if (!lockedUserIds.containsAll(memberIds)) return Optional.empty();

        var version = gameDirectory.getPlayableVersion(lobby.getGameId());
        lobby.startGame(version.minPlayers(), version.maxPlayers(), clock.instant());
        return Optional.of(gameSessions.startSession(lobbyId, version, userId, memberIds));
    }

    /** For members who joined the lobby after the start. They get into the game like everyone else afterwards. */
    @Transactional
    void joinGame(String keycloakSubject, UUID lobbyId) {
        // In the order that LobbyLocks explains.
        var userId = lobbyLocks.lockPlayer(keycloakSubject);
        gameSessions.lockActiveSession(lobbyId);
        var lobby = lobbyLocks.lockLobbyOfMember(lobbyId, userId);
        gameSessions.joinActiveSession(lobbyId, userId);
        lobby.recordGameProgress(clock.instant());
    }

    /**
     * @param isAdmin admins can cancel every session in an emergency, also if everyone has left the lobby
     */
    @Transactional
    void cancelSession(String keycloakSubject, boolean isAdmin, UUID sessionId) {
        var userId = userDirectory.getUserId(keycloakSubject);
        var lobby = lobbyLocks.lockLobby(gameSessions.lockSession(sessionId)).orElseThrow();
        if (lobby.isHost(userId)) {
            gameSessions.cancelSession(sessionId, EndReason.CANCELLED_BY_HOST);
        } else if (isAdmin) {
            gameSessions.cancelSession(sessionId, EndReason.CANCELLED_BY_ADMIN);
        } else {
            throw lobby.hasMember(userId) ? LobbyProblems.createNotTheHost() : SessionProblems.createSessionNotFound();
        }
    }
}
