package dev.gamehub.lobby.member;

import dev.gamehub.lobby.call.GameCallService;
import dev.gamehub.lobby.state.InviteCode;
import dev.gamehub.lobby.state.Lobby;
import dev.gamehub.lobby.state.LobbyDescriber;
import dev.gamehub.lobby.state.LobbyDetails;
import dev.gamehub.lobby.state.LobbyExit;
import dev.gamehub.lobby.state.LobbyLocks;
import dev.gamehub.lobby.state.LobbyPresence;
import dev.gamehub.lobby.state.LobbyProblems;
import dev.gamehub.lobby.state.LobbyRepository;
import dev.gamehub.lobby.state.LobbyVisibility;
import dev.gamehub.platform.ProblemException;
import dev.gamehub.registry.GameDirectory;
import dev.gamehub.session.GameSessions;
import dev.gamehub.user.UserDirectory;
import java.time.Clock;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.stream.Stream;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** What every player can do: get into a lobby, look at it, get ready and leave. */
@Service
class MembershipService {

    private final LobbyRepository lobbyRepository;
    private final LobbyLocks lobbyLocks;
    private final LobbyExit lobbyExit;
    private final LobbyPresence lobbyPresence;
    private final GameSessions gameSessions;
    private final LobbyDescriber lobbyDescriber;
    private final WrongInviteCodes wrongInviteCodes;
    private final GameCallService gameCallService;
    private final GameDirectory gameDirectory;
    private final UserDirectory userDirectory;
    private final Clock clock;

    MembershipService(
            LobbyRepository lobbyRepository,
            LobbyLocks lobbyLocks,
            LobbyExit lobbyExit,
            LobbyPresence lobbyPresence,
            GameSessions gameSessions,
            LobbyDescriber lobbyDescriber,
            WrongInviteCodes wrongInviteCodes,
            GameCallService gameCallService,
            GameDirectory gameDirectory,
            UserDirectory userDirectory,
            Clock clock) {
        this.lobbyRepository = lobbyRepository;
        this.lobbyLocks = lobbyLocks;
        this.lobbyExit = lobbyExit;
        this.lobbyPresence = lobbyPresence;
        this.gameSessions = gameSessions;
        this.lobbyDescriber = lobbyDescriber;
        this.wrongInviteCodes = wrongInviteCodes;
        this.gameCallService = gameCallService;
        this.gameDirectory = gameDirectory;
        this.userDirectory = userDirectory;
        this.clock = clock;
    }

    @Transactional
    LobbyDetails createLobby(
            String keycloakSubject, String gameSlug, boolean mayLeaveCurrentLobby, boolean privateLobby) {
        var userId = lobbyLocks.lockPlayer(keycloakSubject);
        var game = gameDirectory.getPlayableGame(gameSlug);
        var currentLobbyId = lobbyRepository.findIdByMember(userId);
        currentLobbyId.ifPresent(gameSessions::lockActiveSession);
        currentLobbyId
                .flatMap(lobbyLocks::lockLobby)
                .ifPresent(currentLobby -> leaveForAnotherLobby(currentLobby, userId, mayLeaveCurrentLobby));
        var lobby = lobbyRepository.save(new Lobby(userId, game.id(), generateUnusedInviteCode(), clock.instant()));
        if (privateLobby) lobby.changeVisibility(LobbyVisibility.PRIVATE, clock.instant());
        return lobbyDescriber.describeLobby(lobby, userId);
    }

    /** A collision is almost impossible. If it happens in the same moment, the database refuses the second lobby. */
    private InviteCode generateUnusedInviteCode() {
        var inviteCode = InviteCode.generate();
        while (lobbyRepository.existsByInviteCode(inviteCode.value())) {
            inviteCode = InviteCode.generate();
        }
        return inviteCode;
    }

    @Transactional
    LobbyDetails joinLobby(String keycloakSubject, String enteredInviteCode, boolean mayLeaveCurrentLobby) {
        var userId = lobbyLocks.lockPlayer(keycloakSubject);
        // While the player is locked, so that codes tried at the same time all count.
        wrongInviteCodes.requireAttemptLeft(keycloakSubject);
        var lobbyId = InviteCode.parse(enteredInviteCode)
                .flatMap(inviteCode -> lobbyRepository.findIdByInviteCode(inviteCode.value()));
        return enterLobby(
                userId, lobbyId, lobby -> true, () -> refuseInviteCode(keycloakSubject), mayLeaveCurrentLobby);
    }

    /** Without an invite code, because the lobby is public or a member called the player. The host may have closed the lobby or made it private since the player saw it. */
    @Transactional
    LobbyDetails joinPublicLobby(String keycloakSubject, UUID lobbyId, boolean mayLeaveCurrentLobby) {
        var userId = lobbyLocks.lockPlayer(keycloakSubject);
        return enterLobby(
                userId,
                Optional.of(lobbyId),
                lobby -> lobby.isPublic() || lobby.hasMember(userId) || gameCallService.isCalled(userId, lobbyId),
                LobbyProblems::createLobbyNotPublic,
                mayLeaveCurrentLobby);
    }

    /**
     * If anything fails, the transaction also takes back that the player left their current lobby.
     *
     * @param mayEnter asked once nobody else can change the lobby anymore
     * @param createRefusal for a lobby that does not exist, is closed or must not be entered. The answer is always the
     *     same, so that nobody learns which lobbies exist.
     */
    private LobbyDetails enterLobby(
            UUID userId,
            Optional<UUID> lobbyIdToJoin,
            Predicate<Lobby> mayEnter,
            Supplier<ProblemException> createRefusal,
            boolean mayLeaveCurrentLobby) {
        var currentLobbyId = lobbyRepository.findIdByMember(userId);
        currentLobbyId.ifPresent(gameSessions::lockActiveSession);
        var lockedLobbies = lobbyRepository.findByIdsForUpdate(Stream.of(lobbyIdToJoin, currentLobbyId)
                .flatMap(Optional::stream)
                .toList());

        var lobbyToJoin = lockedLobbies.stream()
                .filter(lobby -> lobbyIdToJoin.filter(lobby.getId()::equals).isPresent())
                .filter(lobby -> !lobby.isClosed())
                .filter(mayEnter)
                .findFirst()
                .orElseThrow(createRefusal);
        if (!lobbyToJoin.hasMember(userId)) {
            var maxPlayers = gameDirectory.getGame(lobbyToJoin.getGameId()).maxPlayers();
            // First, so that nobody is asked to give up their current lobby for nothing.
            lobbyToJoin.requireRoomFor(userId, maxPlayers);
            lockedLobbies.stream()
                    .filter(lobby -> lobby != lobbyToJoin)
                    .forEach(currentLobby -> leaveForAnotherLobby(currentLobby, userId, mayLeaveCurrentLobby));
            lobbyToJoin.join(userId, maxPlayers, clock.instant());
            gameCallService.endCall(userId, lobbyToJoin.getId());
        }
        return lobbyDescriber.describeLobby(lobbyToJoin, userId);
    }

    private ProblemException refuseInviteCode(String keycloakSubject) {
        wrongInviteCodes.recordWrongCode(keycloakSubject);
        return new ProblemException(
                HttpStatus.NOT_FOUND, "INVITE_CODE_INVALID", "There is no lobby with this invite code");
    }

    /** @param isAllowed whether the player confirmed that they want to leave */
    private void leaveForAnotherLobby(Lobby currentLobby, UUID userId, boolean isAllowed) {
        // The host may have removed the player while this request was waiting for the lobby.
        if (!currentLobby.hasMember(userId)) return;
        if (!isAllowed && isWorthAsking(currentLobby, userId)) {
            throw new ProblemException(HttpStatus.CONFLICT, "ALREADY_IN_LOBBY", "You are already in another lobby");
        }
        lobbyExit.leaveLobby(currentLobby, userId);
        // Right away, because the database only accepts the player in the next lobby after they left this one.
        lobbyRepository.flush();
    }

    /**
     * Whoever only closes the page stays a member, often without knowing it. If nobody else is there and no game is
     * running, they lose nothing by leaving, and the question would only confuse them. A lobby from a moment ago is not
     * forgotten: a second click or another device must not replace it.
     */
    private boolean isWorthAsking(Lobby currentLobby, UUID userId) {
        return currentLobby.isInGame()
                || lobbyPresence.hasJustJoined(currentLobby.getJoinedAt(userId))
                || currentLobby.getUserIdsByJoining().stream()
                        .filter(memberUserId -> !memberUserId.equals(userId))
                        .anyMatch(memberUserId ->
                                lobbyPresence.isConnected(memberUserId, currentLobby.getJoinedAt(memberUserId)));
    }

    /** Sees everything as of one moment, so that the members always match the revision. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    LobbyDetails getCurrentLobby(String keycloakSubject) {
        var userId = userDirectory.getUserId(keycloakSubject);
        return lobbyRepository
                .findIdByMember(userId)
                .flatMap(lobbyRepository::findById)
                .map(lobby -> lobbyDescriber.describeLobby(lobby, userId))
                .orElseThrow(
                        () -> new ProblemException(HttpStatus.NOT_FOUND, "NOT_IN_LOBBY", "You are not in a lobby"));
    }

    /** Like {@link #getCurrentLobby}. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    LobbyDetails getLobby(String keycloakSubject, UUID lobbyId) {
        var userId = userDirectory.getUserId(keycloakSubject);
        return lobbyRepository
                .findById(lobbyId)
                .filter(lobby -> lobby.hasMember(userId))
                .map(lobby -> lobbyDescriber.describeLobby(lobby, userId))
                .orElseThrow(LobbyProblems::createLobbyNotFound);
    }

    @Transactional
    void changeReady(String keycloakSubject, UUID lobbyId, boolean ready) {
        var userId = userDirectory.getUserId(keycloakSubject);
        lobbyLocks.lockLobbyOfMember(lobbyId, userId).changeReady(userId, ready, clock.instant());
    }

    @Transactional
    void leaveLobby(String keycloakSubject, UUID lobbyId) {
        // In the order that LobbyLocks explains.
        var userId = lobbyLocks.lockPlayer(keycloakSubject);
        gameSessions.lockActiveSession(lobbyId);
        lobbyExit.leaveLobby(lobbyLocks.lockLobbyOfMember(lobbyId, userId), userId);
    }
}
