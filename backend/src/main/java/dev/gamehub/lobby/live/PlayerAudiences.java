package dev.gamehub.lobby.live;

import dev.gamehub.lobby.call.GameCallService;
import dev.gamehub.lobby.call.GameCallsChanged;
import dev.gamehub.lobby.call.OnlinePlayers;
import dev.gamehub.lobby.call.OnlineVisibilityChanged;
import dev.gamehub.lobby.friend.FriendPresences;
import dev.gamehub.lobby.news.PlayerNewsService;
import dev.gamehub.lobby.state.LobbyChanged;
import dev.gamehub.lobby.state.LobbyProperties;
import dev.gamehub.user.DisplayNameChanged;
import dev.gamehub.user.FriendDirectory;
import dev.gamehub.user.FriendshipsChanged;
import jakarta.annotation.PreDestroy;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import tools.jackson.databind.json.JsonMapper;

/** Everyone who has any page of the hub open. They learn who calls them into a lobby and which friends are online. */
@Component
class PlayerAudiences {

    /** @param refreshing sends the current news to all open pages of the player */
    private record Audience(Set<LiveConnection> connections, RepeatableTask refreshing) {}

    private static final Logger log = LoggerFactory.getLogger(PlayerAudiences.class);

    private final GameCallService gameCallService;
    private final OnlinePlayers onlinePlayers;
    private final ArcadeAudience arcadeAudience;
    private final PlayerNewsService playerNewsService;
    private final FriendPresences friendPresences;
    private final FriendDirectory friendDirectory;
    private final LobbyProperties properties;
    private final TaskScheduler taskScheduler;
    private final JsonMapper jsonMapper;

    /** For the same reason as in {@link LobbyAudiences}. */
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();

    private final Map<UUID, Audience> audiencesByUserId = new ConcurrentHashMap<>();
    private final RepeatableTask refreshingFriends = new RepeatableTask(executor, this::refreshFriends);

    PlayerAudiences(
            GameCallService gameCallService,
            OnlinePlayers onlinePlayers,
            ArcadeAudience arcadeAudience,
            PlayerNewsService playerNewsService,
            FriendPresences friendPresences,
            FriendDirectory friendDirectory,
            LobbyProperties properties,
            TaskScheduler taskScheduler,
            JsonMapper jsonMapper) {
        this.gameCallService = gameCallService;
        this.onlinePlayers = onlinePlayers;
        this.arcadeAudience = arcadeAudience;
        this.playerNewsService = playerNewsService;
        this.friendPresences = friendPresences;
        this.friendDirectory = friendDirectory;
        this.properties = properties;
        this.taskScheduler = taskScheduler;
        this.jsonMapper = jsonMapper;
    }

    /** Lets running work finish, because interrupting it would break its database connection. */
    @PreDestroy
    void stopSending() throws InterruptedException {
        executor.shutdown();
        executor.awaitTermination(5, TimeUnit.SECONDS);
    }

    ExecutorService getExecutor() {
        return executor;
    }

    void addConnection(LiveConnection connection) {
        var userId = connection.getUserId();
        onlinePlayers.addConnection(userId);
        arcadeAudience.refreshPlayers();
        audiencesByUserId.compute(userId, (id, existingAudience) -> {
            var audience = existingAudience != null
                    ? existingAudience
                    : new Audience(ConcurrentHashMap.newKeySet(), new RepeatableTask(executor, () -> sendNews(userId)));
            audience.connections().add(connection);
            return audience;
        });
        refreshPlayer(userId);
        refreshingFriends.requestRun();
    }

    void removeConnection(LiveConnection connection) {
        var userId = connection.getUserId();
        onlinePlayers.removeConnection(userId);
        arcadeAudience.refreshPlayersLater();
        audiencesByUserId.computeIfPresent(userId, (id, audience) -> {
            audience.connections().remove(connection);
            return audience.connections().isEmpty() ? null : audience;
        });
        // Until then, the player counts as online and usually comes back.
        var endOfWaiting = taskScheduler.getClock().instant().plus(properties.reconnectPeriod());
        taskScheduler.schedule(refreshingFriends::requestRun, endOfWaiting);
    }

    @EventListener
    void refreshPlayer(GameCallsChanged event) {
        refreshPlayer(event.userId());
    }

    /** The game may be another one, or the lobby is gone. */
    @TransactionalEventListener
    void refreshCalledPlayers(LobbyChanged event) {
        gameCallService.findCalledPlayers(event.lobbyId()).forEach(this::refreshPlayer);
        // A game may have started or ended.
        refreshingFriends.requestRun();
    }

    @TransactionalEventListener(OnlineVisibilityChanged.class)
    void refreshFriendsOfHiddenPlayer() {
        refreshingFriends.requestRun();
    }

    @TransactionalEventListener
    void refreshPlayer(FriendshipsChanged event) {
        refreshPlayer(event.userId());
    }

    @TransactionalEventListener
    void refreshFriendsOfRenamedPlayer(DisplayNameChanged event) {
        friendDirectory.findFriendships(event.userId()).findAllUserIds().forEach(this::refreshPlayer);
    }

    private void refreshFriends() {
        friendPresences.findPlayersWithNews().forEach(this::refreshPlayer);
    }

    private void refreshPlayer(UUID userId) {
        var audience = audiencesByUserId.get(userId);
        if (audience != null) audience.refreshing().requestRun();
    }

    private void sendNews(UUID userId) {
        var audience = audiencesByUserId.get(userId);
        if (audience == null) return;
        var connections = List.copyOf(audience.connections());
        try {
            var news = jsonMapper.writeValueAsString(playerNewsService.describeNews(userId));
            connections.forEach(connection -> connection.sendText(news));
        } catch (RuntimeException exception) {
            log.error("Could not read the news of a player, so their pages have to connect again", exception);
            connections.forEach(connection -> connection.close(ConnectionEnd.STATE_UNKNOWN));
        }
    }
}
