package dev.gamehub.lobby.state;

import dev.gamehub.lobby.state.LobbyDetails.LobbyGame;
import dev.gamehub.lobby.state.LobbyDetails.LobbyMember;
import dev.gamehub.registry.GameDirectory;
import dev.gamehub.session.GameSessions;
import dev.gamehub.session.Participation;
import dev.gamehub.user.UserDirectory;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Puts a lobby together with what other modules know about its game, its members and its last session. */
@Component
public class LobbyDescriber {

    private final GameDirectory gameDirectory;
    private final UserDirectory userDirectory;
    private final LobbyPresence lobbyPresence;
    private final GameSessions gameSessions;

    LobbyDescriber(
            GameDirectory gameDirectory,
            UserDirectory userDirectory,
            LobbyPresence lobbyPresence,
            GameSessions gameSessions) {
        this.gameDirectory = gameDirectory;
        this.userDirectory = userDirectory;
        this.lobbyPresence = lobbyPresence;
        this.gameSessions = gameSessions;
    }

    /** @param viewerUserId the member who gets to see it, or null if that is decided later */
    public LobbyDetails describeLobby(Lobby lobby, UUID viewerUserId) {
        return new LobbyDetails(
                lobby.getId(),
                lobby.getInviteCode(),
                lobby.getVisibility(),
                lobby.getStatus(),
                lobby.getRevision(),
                describeGame(lobby.getGameId()),
                describeMembers(lobby, viewerUserId),
                gameSessions.findLastSession(lobby.getId()).orElse(null));
    }

    private LobbyGame describeGame(UUID gameId) {
        var game = gameDirectory.getGame(gameId);
        return new LobbyGame(
                game.slug(), game.name(), game.minPlayers(), game.maxPlayers(), game.hasImage(), game.playable());
    }

    private List<LobbyMember> describeMembers(Lobby lobby, UUID viewerUserId) {
        var userIds = lobby.getUserIdsByJoining();
        var displayNames = userDirectory.findDisplayNames(userIds);
        var participations = gameSessions.findParticipations(lobby.getId());
        return userIds.stream()
                .map(userId -> new LobbyMember(
                        userId,
                        displayNames.get(userId),
                        lobby.isHost(userId),
                        lobby.isReady(userId),
                        userId.equals(viewerUserId),
                        lobbyPresence.isConnected(userId, lobby.getJoinedAt(userId)),
                        participations.getOrDefault(userId, Participation.NONE)))
                .toList();
    }
}
