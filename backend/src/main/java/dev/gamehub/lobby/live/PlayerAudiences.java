package dev.gamehub.lobby.live;

import dev.gamehub.lobby.call.GameCallService;
import dev.gamehub.lobby.call.GameCallsChanged;
import dev.gamehub.lobby.call.OnlinePlayers;
import dev.gamehub.lobby.call.PlayerNews;
import dev.gamehub.lobby.state.LobbyChanged;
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
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import tools.jackson.databind.json.JsonMapper;

/** Everyone who has any page of the hub open, and who calls them into a lobby. */
@Component
class PlayerAudiences {

    /** @param refreshing sends the current calls to all open pages of the player */
    private record Audience(Set<LiveConnection> connections, RepeatableTask refreshing) {}

    private static final Logger log = LoggerFactory.getLogger(PlayerAudiences.class);

    private final GameCallService gameCallService;
    private final OnlinePlayers onlinePlayers;
    private final ArcadeAudience arcadeAudience;
    private final JsonMapper jsonMapper;

    /** For the same reason as in {@link LobbyAudiences}. */
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();

    private final Map<UUID, Audience> audiencesByUserId = new ConcurrentHashMap<>();

    PlayerAudiences(
            GameCallService gameCallService,
            OnlinePlayers onlinePlayers,
            ArcadeAudience arcadeAudience,
            JsonMapper jsonMapper) {
        this.gameCallService = gameCallService;
        this.onlinePlayers = onlinePlayers;
        this.arcadeAudience = arcadeAudience;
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
                    : new Audience(
                            ConcurrentHashMap.newKeySet(), new RepeatableTask(executor, () -> sendCalls(userId)));
            audience.connections().add(connection);
            return audience;
        });
        refreshPlayer(userId);
    }

    void removeConnection(LiveConnection connection) {
        var userId = connection.getUserId();
        onlinePlayers.removeConnection(userId);
        arcadeAudience.refreshPlayersLater();
        audiencesByUserId.computeIfPresent(userId, (id, audience) -> {
            audience.connections().remove(connection);
            return audience.connections().isEmpty() ? null : audience;
        });
    }

    @EventListener
    void refreshPlayer(GameCallsChanged event) {
        refreshPlayer(event.userId());
    }

    /** The game may be another one, or the lobby is gone. */
    @TransactionalEventListener
    void refreshCalledPlayers(LobbyChanged event) {
        gameCallService.findCalledPlayers(event.lobbyId()).forEach(this::refreshPlayer);
    }

    private void refreshPlayer(UUID userId) {
        var audience = audiencesByUserId.get(userId);
        if (audience != null) audience.refreshing().requestRun();
    }

    private void sendCalls(UUID userId) {
        var audience = audiencesByUserId.get(userId);
        if (audience == null) return;
        var connections = List.copyOf(audience.connections());
        try {
            var news = jsonMapper.writeValueAsString(new PlayerNews(gameCallService.findCalls(userId)));
            connections.forEach(connection -> connection.sendText(news));
        } catch (RuntimeException exception) {
            log.error("Could not read who calls a player, so their pages have to connect again", exception);
            connections.forEach(connection -> connection.close(ConnectionEnd.STATE_UNKNOWN));
        }
    }
}
