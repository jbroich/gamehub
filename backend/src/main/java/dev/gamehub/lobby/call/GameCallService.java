package dev.gamehub.lobby.call;

import dev.gamehub.lobby.call.GameCalls.GameCall;
import dev.gamehub.lobby.push.PushMessage;
import dev.gamehub.lobby.push.PushSender;
import dev.gamehub.lobby.push.PushService;
import dev.gamehub.lobby.state.Lobby;
import dev.gamehub.lobby.state.LobbyProblems;
import dev.gamehub.lobby.state.LobbyProperties;
import dev.gamehub.lobby.state.LobbyRepository;
import dev.gamehub.platform.ProblemException;
import dev.gamehub.registry.GameDirectory;
import dev.gamehub.user.AccountDeleted;
import dev.gamehub.user.UserDirectory;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Lets members of a lobby call others who are online. See ADR 030. */
@Service
public class GameCallService {

    private final GameCalls gameCalls;
    private final PushService pushService;
    private final PushSender pushSender;
    private final OnlinePlayers onlinePlayers;
    private final InvisiblePlayerRepository invisiblePlayerRepository;
    private final LobbyRepository lobbyRepository;
    private final LobbyProperties properties;
    private final GameDirectory gameDirectory;
    private final UserDirectory userDirectory;
    private final ApplicationEventPublisher eventPublisher;
    private final TaskScheduler taskScheduler;

    GameCallService(
            GameCalls gameCalls,
            PushService pushService,
            PushSender pushSender,
            OnlinePlayers onlinePlayers,
            InvisiblePlayerRepository invisiblePlayerRepository,
            LobbyRepository lobbyRepository,
            LobbyProperties properties,
            GameDirectory gameDirectory,
            UserDirectory userDirectory,
            ApplicationEventPublisher eventPublisher,
            TaskScheduler taskScheduler) {
        this.gameCalls = gameCalls;
        this.pushService = pushService;
        this.pushSender = pushSender;
        this.onlinePlayers = onlinePlayers;
        this.invisiblePlayerRepository = invisiblePlayerRepository;
        this.lobbyRepository = lobbyRepository;
        this.properties = properties;
        this.gameDirectory = gameDirectory;
        this.userDirectory = userDirectory;
        this.eventPublisher = eventPublisher;
        this.taskScheduler = taskScheduler;
    }

    /**
     * @param online whether they have a page of the hub open. Otherwise, a message reaches them on one of their devices.
     * @param call null as long as nobody called this player into the lobby
     */
    record CallablePlayer(
            UUID userId,
            String displayName,
            boolean online,
            @Nullable CallStatus call) {}

    enum CallStatus {
        WAITING,
        DECLINED
    }

    /** Everybody whom the members of this lobby could call. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    List<CallablePlayer> findCallablePlayers(String keycloakSubject, UUID lobbyId) {
        var callerUserId = userDirectory.getUserId(keycloakSubject);
        var lobby = getLobbyOfMember(callerUserId, lobbyId);
        var onlineUserIds = onlinePlayers.findUserIds();
        return userDirectory.findDisplayNames(findCallableUserIds(lobby)).entrySet().stream()
                .map(player -> new CallablePlayer(
                        player.getKey(),
                        player.getValue(),
                        onlineUserIds.contains(player.getKey()),
                        findCallStatus(player.getKey(), lobbyId, callerUserId)))
                .sorted(Comparator.comparing(CallablePlayer::displayName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private @Nullable CallStatus findCallStatus(UUID userId, UUID lobbyId, UUID callerUserId) {
        if (gameCalls.hasDeclined(userId, callerUserId)) return CallStatus.DECLINED;
        return gameCalls
                .findCall(userId, lobbyId)
                .map(call -> call.declined() ? CallStatus.DECLINED : CallStatus.WAITING)
                .orElse(null);
    }

    private Set<UUID> findCallableUserIds(Lobby lobby) {
        // Whoever is in a game right now should not be disturbed by a message.
        var userIds = new HashSet<>(pushService.findReachableUserIds());
        userIds.removeAll(lobbyRepository.findMemberIdsInGame());
        userIds.addAll(onlinePlayers.findUserIds());
        lobby.getUserIdsByJoining().forEach(userIds::remove);
        userIds.removeAll(lobby.getRemovedUserIds());
        userIds.removeAll(invisiblePlayerRepository.findInvisible(userIds));
        return userIds;
    }

    /** Safe to repeat. The answer never says why somebody cannot be called, for example that they are invisible. */
    @Transactional(readOnly = true)
    void callPlayer(String keycloakSubject, UUID lobbyId, UUID calledUserId) {
        var callerUserId = userDirectory.getUserId(keycloakSubject);
        var lobby = getLobbyOfMember(callerUserId, lobbyId);
        if (!findCallableUserIds(lobby).contains(calledUserId)) {
            throw new ProblemException(HttpStatus.CONFLICT, "PLAYER_NOT_AVAILABLE", "This player is not available");
        }
        lobby.requireRoomFor(
                calledUserId, gameDirectory.getGame(lobby.getGameId()).maxPlayers());
        if (!gameCalls.addCall(calledUserId, lobbyId, callerUserId)) return;
        eventPublisher.publishEvent(new GameCallsChanged(calledUserId));
        findCalls(calledUserId).stream()
                .filter(call -> call.lobbyId().equals(lobbyId))
                .forEach(call -> pushSender.sendLater(
                        calledUserId,
                        new PushMessage(lobbyId, call.callerName(), call.gameName()),
                        properties.gameCallLifetime()));
        // Then it disappears from their pages.
        taskScheduler.schedule(
                () -> eventPublisher.publishEvent(new GameCallsChanged(calledUserId)),
                taskScheduler.getClock().instant().plus(properties.gameCallLifetime()));
    }

    private Lobby getLobbyOfMember(UUID userId, UUID lobbyId) {
        return lobbyRepository
                .findById(lobbyId)
                .filter(lobby -> lobby.hasMember(userId))
                .orElseThrow(LobbyProblems::createLobbyNotFound);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    PlayerNews getNews(String keycloakSubject) {
        return new PlayerNews(findCalls(userDirectory.getUserId(keycloakSubject)));
    }

    /** Safe to repeat. */
    void declineCall(String keycloakSubject, UUID lobbyId) {
        var userId = userDirectory.getUserId(keycloakSubject);
        gameCalls.declineCall(userId, lobbyId);
        // Also for other devices of the player.
        eventPublisher.publishEvent(new GameCallsChanged(userId));
    }

    /** Whether the player got a call into this lobby and has not declined it. */
    public boolean isCalled(UUID userId, UUID lobbyId) {
        return gameCalls.isCalled(userId, lobbyId);
    }

    /** The player is in the lobby now. If they leave it again, others can call them once more. */
    public void endCall(UUID userId, UUID lobbyId) {
        gameCalls.removeCall(userId, lobbyId);
        eventPublisher.publishEvent(new GameCallsChanged(userId));
    }

    /** What the player can still answer. A lobby may be gone by now, or have another game. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<GameCallDetails> findCalls(UUID userId) {
        return gameCalls.findOpenCalls(userId).stream()
                .flatMap(call -> describeCall(call, userId).stream())
                .toList();
    }

    private Optional<GameCallDetails> describeCall(GameCall call, UUID userId) {
        var callerName = userDirectory
                .findDisplayNames(List.of(call.callerUserId()))
                // Missing if they deleted their account.
                .get(call.callerUserId());
        if (callerName == null) return Optional.empty();
        return lobbyRepository
                .findById(call.lobbyId())
                .filter(lobby -> !lobby.isClosed())
                .filter(lobby -> !lobby.hasMember(userId))
                .filter(lobby -> !lobby.getRemovedUserIds().contains(userId))
                .map(lobby -> new GameCallDetails(
                        lobby.getId(),
                        call.callerUserId(),
                        callerName,
                        gameDirectory.getGame(lobby.getGameId()).name()));
    }

    public List<UUID> findCalledPlayers(UUID lobbyId) {
        return gameCalls.findCalledPlayers(lobbyId);
    }

    @Transactional(readOnly = true)
    boolean isVisible(String keycloakSubject) {
        return !invisiblePlayerRepository.existsByUserId(userDirectory.getUserId(keycloakSubject));
    }

    @Transactional
    void changeVisibility(String keycloakSubject, boolean visible) {
        var userId = userDirectory.getUserId(keycloakSubject);
        if (visible) invisiblePlayerRepository.show(userId);
        else invisiblePlayerRepository.hide(userId);
        eventPublisher.publishEvent(new OnlineVisibilityChanged());
    }

    /** Within the transaction that deletes the account. */
    @EventListener
    void removeReferences(AccountDeleted event) {
        invisiblePlayerRepository.show(event.userId());
        gameCalls.forgetPlayer(event.userId());
    }
}
