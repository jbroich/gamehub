package dev.gamehub.lobby.live;

import dev.gamehub.lobby.state.Lobby;
import dev.gamehub.lobby.state.LobbyDescriber;
import dev.gamehub.lobby.state.LobbyPresence;
import dev.gamehub.lobby.state.LobbyRepository;
import dev.gamehub.user.UserDirectory;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Reads what the open pages show. */
@Service
class LobbySnapshotService {

    private final LobbyRepository lobbyRepository;
    private final LobbyDescriber lobbyDescriber;
    private final LobbyPresence lobbyPresence;
    private final UserDirectory userDirectory;

    LobbySnapshotService(
            LobbyRepository lobbyRepository,
            LobbyDescriber lobbyDescriber,
            LobbyPresence lobbyPresence,
            UserDirectory userDirectory) {
        this.lobbyRepository = lobbyRepository;
        this.lobbyDescriber = lobbyDescriber;
        this.lobbyPresence = lobbyPresence;
        this.userDirectory = userDirectory;
    }

    /** Returns the user ID, or nothing if the player is not a member of this lobby. */
    @Transactional(readOnly = true)
    Optional<UUID> findMember(UUID lobbyId, String keycloakSubject) {
        var userId = userDirectory.getUserId(keycloakSubject);
        return lobbyRepository.findIdByMember(userId).filter(lobbyId::equals).map(ownLobbyId -> userId);
    }

    /** Everything as of one moment, so that members, names and game always belong together. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    LobbySnapshot takeSnapshot(UUID lobbyId) {
        var openLobby = lobbyRepository.findById(lobbyId).filter(lobby -> !lobby.isClosed());
        return openLobby
                .map(lobby -> new LobbySnapshot(
                        lobbyDescriber.describeLobby(lobby, null), lobby.getRemovedUserIds(), isSomeoneExpected(lobby)))
                .orElseGet(() -> new LobbySnapshot(null, Set.of(), false));
    }

    private boolean isSomeoneExpected(Lobby lobby) {
        return lobby.getUserIdsByJoining().stream()
                .anyMatch(userId -> lobbyPresence.isStillExpected(userId, lobby.getJoinedAt(userId)));
    }

    @Transactional(readOnly = true)
    List<UUID> findLobbyIdsWithGame(UUID gameId) {
        return lobbyRepository.findIdsByGame(gameId);
    }

    @Transactional(readOnly = true)
    Optional<UUID> findLobbyIdOf(UUID userId) {
        return lobbyRepository.findIdByMember(userId);
    }
}
