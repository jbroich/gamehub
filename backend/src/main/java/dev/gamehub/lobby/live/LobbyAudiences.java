package dev.gamehub.lobby.live;

import dev.gamehub.lobby.state.LobbyPresence;
import dev.gamehub.lobby.state.LobbyProperties;
import jakarta.annotation.PreDestroy;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** Everyone who has a lobby open, and what they get to see. */
@Component
class LobbyAudiences {

    /** @param refreshing sends the newest state of the lobby to all of its connections */
    private record Audience(Set<LobbyConnection> connections, RepeatableTask refreshing) {}

    private final LobbySnapshotService snapshotService;
    private final LobbyPresence lobbyPresence;
    private final LobbyProperties properties;
    private final TaskScheduler taskScheduler;
    private final JsonMapper jsonMapper;

    /**
     * Never the thread that has changed the lobby: it still holds its database connection, and waiting for a second one
     * could stop the whole hub.
     */
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();

    private final Map<UUID, Audience> audiencesByLobbyId = new ConcurrentHashMap<>();

    LobbyAudiences(
            LobbySnapshotService snapshotService,
            LobbyPresence lobbyPresence,
            LobbyProperties properties,
            TaskScheduler taskScheduler,
            JsonMapper jsonMapper) {
        this.snapshotService = snapshotService;
        this.lobbyPresence = lobbyPresence;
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

    void addConnection(UUID lobbyId, LobbyConnection connection) {
        lobbyPresence.addConnection(connection.getUserId());
        audiencesByLobbyId.compute(lobbyId, (id, existingAudience) -> {
            var audience = existingAudience != null ? existingAudience : createAudience(lobbyId);
            audience.connections().add(connection);
            return audience;
        });
        refreshLobby(lobbyId);
    }

    private Audience createAudience(UUID lobbyId) {
        return new Audience(
                ConcurrentHashMap.newKeySet(), new RepeatableTask(executor, () -> sendNewestState(lobbyId)));
    }

    void removeConnection(UUID lobbyId, LobbyConnection connection) {
        lobbyPresence.removeConnection(connection.getUserId());
        audiencesByLobbyId.computeIfPresent(lobbyId, (id, audience) -> {
            audience.connections().remove(connection);
            return audience.connections().isEmpty() ? null : audience;
        });
        refreshLobby(lobbyId);
    }

    /** Does nothing if nobody has the lobby open. */
    void refreshLobby(UUID lobbyId) {
        var audience = audiencesByLobbyId.get(lobbyId);
        if (audience != null) audience.refreshing().requestRun();
    }

    private void sendNewestState(UUID lobbyId) {
        var audience = audiencesByLobbyId.get(lobbyId);
        if (audience == null) return;
        var snapshot = snapshotService.takeSnapshot(lobbyId);
        for (var connection : audience.connections()) {
            showSnapshot(snapshot, connection);
        }
        if (snapshot.mayLoseSomeoneSoon()) {
            // Until then they count as connected. Looks again whether they came back.
            var endOfWaiting = taskScheduler.getClock().instant().plus(properties.reconnectPeriod());
            taskScheduler.schedule(() -> refreshLobby(lobbyId), endOfWaiting);
        }
    }

    private void showSnapshot(LobbySnapshot snapshot, LobbyConnection connection) {
        var userId = connection.getUserId();
        if (snapshot.hasMember(userId)) {
            connection.sendText(jsonMapper.writeValueAsString(snapshot.details().showTo(userId)));
        } else if (snapshot.isClosed()) {
            connection.close(ConnectionEnd.LOBBY_CLOSED);
        } else if (snapshot.removedUserIds().contains(userId)) {
            connection.close(ConnectionEnd.REMOVED_BY_HOST);
        } else {
            connection.close(ConnectionEnd.LEFT_LOBBY);
        }
    }
}
