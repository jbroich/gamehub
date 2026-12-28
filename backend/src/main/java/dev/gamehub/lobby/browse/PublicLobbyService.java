package dev.gamehub.lobby.browse;

import dev.gamehub.lobby.state.Lobby;
import dev.gamehub.lobby.state.LobbyPresence;
import dev.gamehub.lobby.state.LobbyRepository;
import dev.gamehub.lobby.state.LobbyStatus;
import dev.gamehub.registry.GameDirectory;
import dev.gamehub.registry.GameSummary;
import dev.gamehub.user.UserDirectory;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Where players can join without an invite code. */
@Service
class PublicLobbyService {

    private final LobbyRepository lobbyRepository;
    private final LobbyPresence lobbyPresence;
    private final GameDirectory gameDirectory;
    private final UserDirectory userDirectory;

    PublicLobbyService(
            LobbyRepository lobbyRepository,
            LobbyPresence lobbyPresence,
            GameDirectory gameDirectory,
            UserDirectory userDirectory) {
        this.lobbyRepository = lobbyRepository;
        this.lobbyPresence = lobbyPresence;
        this.gameDirectory = gameDirectory;
        this.userDirectory = userDirectory;
    }

    /**
     * A lobby as somebody sees it who is not in it. Without the invite code, which would still work after the lobby
     * became private.
     *
     * @param members in the order they joined
     * @param yours whether the player who asked is a member already
     */
    record PublicLobby(UUID id, LobbyStatus status, PublicGame game, List<PublicMember> members, boolean yours) {}

    record PublicGame(String slug, String name, int maxPlayers, boolean hasImage) {}

    record PublicMember(UUID userId, String displayName, boolean host) {}

    /** The latest one first. Sees everything as of one moment, like the lobby itself. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    List<PublicLobby> findPublicLobbies(String keycloakSubject) {
        var userId = userDirectory.getUserId(keycloakSubject);
        return lobbyRepository.findPublicLobbies(userId).stream()
                .filter(this::isSomebodyThere)
                .flatMap(lobby -> describeLobby(lobby, userId).stream())
                .toList();
    }

    /** Otherwise, players would join a lobby that everybody else left by closing the browser. */
    private boolean isSomebodyThere(Lobby lobby) {
        // During a game, the members are in the game and not in the lobby.
        return lobby.isInGame()
                || lobby.getUserIdsByJoining().stream()
                        .anyMatch(userId -> lobbyPresence.isConnected(userId, lobby.getJoinedAt(userId)));
    }

    /** Empty if the game was disabled, because nobody could play then. */
    private Optional<PublicLobby> describeLobby(Lobby lobby, UUID viewerUserId) {
        return Optional.of(gameDirectory.getGame(lobby.getGameId()))
                .filter(GameSummary::playable)
                .map(game -> new PublicLobby(
                        lobby.getId(),
                        lobby.getStatus(),
                        new PublicGame(game.slug(), game.name(), game.maxPlayers(), game.hasImage()),
                        describeMembers(lobby),
                        lobby.hasMember(viewerUserId)));
    }

    private List<PublicMember> describeMembers(Lobby lobby) {
        var userIds = lobby.getUserIdsByJoining();
        var displayNames = userDirectory.findDisplayNames(userIds);
        return userIds.stream()
                .map(userId -> new PublicMember(userId, displayNames.get(userId), lobby.isHost(userId)))
                .toList();
    }
}
