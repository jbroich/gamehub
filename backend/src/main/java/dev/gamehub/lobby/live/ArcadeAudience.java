package dev.gamehub.lobby.live;

import dev.gamehub.lobby.arcade.ArcadeChanged;
import dev.gamehub.lobby.arcade.ArcadeService;
import dev.gamehub.lobby.arcade.ArcadeVisitors;
import dev.gamehub.lobby.call.OnlineVisibilityChanged;
import dev.gamehub.lobby.state.LobbyProperties;
import dev.gamehub.user.AccountDeleted;
import dev.gamehub.user.DisplayNameChanged;
import jakarta.annotation.PreDestroy;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import tools.jackson.databind.json.JsonMapper;

/** Everyone who has the arcade open, and what they get to see. */
@Component
class ArcadeAudience {

    private static final Logger log = LoggerFactory.getLogger(ArcadeAudience.class);

    private final ArcadeService arcadeService;
    private final ArcadeVisitors arcadeVisitors;
    private final LobbyProperties properties;
    private final TaskScheduler taskScheduler;
    private final JsonMapper jsonMapper;

    /** For the same reason as in {@link LobbyAudiences}. */
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();

    private final Set<LiveConnection> connections = ConcurrentHashMap.newKeySet();
    private final RepeatableTask refreshing = new RepeatableTask(executor, this::sendNewestState);
    private final AtomicBoolean arePlayersOutdated = new AtomicBoolean(true);

    /** Kept between two steps of somebody. Only the task above uses it, which never runs twice at the same time. */
    private volatile Map<UUID, String> visiblePlayers = Map.of();

    ArcadeAudience(
            ArcadeService arcadeService,
            ArcadeVisitors arcadeVisitors,
            LobbyProperties properties,
            TaskScheduler taskScheduler,
            JsonMapper jsonMapper) {
        this.arcadeService = arcadeService;
        this.arcadeVisitors = arcadeVisitors;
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
        arcadeVisitors.addConnection(connection.getUserId());
        connections.add(connection);
        refreshPlayers();
    }

    void removeConnection(LiveConnection connection) {
        connections.remove(connection);
        arcadeVisitors.removeConnection(connection.getUserId());
        refreshPlayersLater();
    }

    /** Somebody came, or has another name now. */
    void refreshPlayers() {
        arePlayersOutdated.set(true);
        refreshArcade();
    }

    /** Somebody lost a connection. Until then, they count as connected and usually come back. */
    void refreshPlayersLater() {
        var endOfWaiting = taskScheduler.getClock().instant().plus(properties.reconnectPeriod());
        taskScheduler.schedule(this::refreshPlayers, endOfWaiting);
    }

    @EventListener(ArcadeChanged.class)
    void refreshArcade() {
        if (!connections.isEmpty()) refreshing.requestRun();
    }

    @TransactionalEventListener({OnlineVisibilityChanged.class, DisplayNameChanged.class, AccountDeleted.class})
    void refreshChangedPlayer() {
        refreshPlayers();
    }

    private void sendNewestState() {
        // Before reading, for the same reason as in LobbyAudiences.
        var currentConnections = List.copyOf(connections);
        try {
            if (arePlayersOutdated.getAndSet(false)) visiblePlayers = arcadeService.findVisiblePlayers();
            for (var connection : currentConnections) {
                var details = arcadeService.describeArcade(connection.getUserId(), visiblePlayers);
                connection.sendText(jsonMapper.writeValueAsString(details));
            }
        } catch (RuntimeException exception) {
            log.error("Could not read who is in the arcade, so its pages have to connect again", exception);
            arePlayersOutdated.set(true);
            currentConnections.forEach(connection -> connection.close(ConnectionEnd.STATE_UNKNOWN));
        }
    }
}
