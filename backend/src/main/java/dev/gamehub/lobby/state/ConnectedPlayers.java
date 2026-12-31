package dev.gamehub.lobby.state;

import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Remembers who has at least one connection of a certain kind open. In memory is enough, because there is only one hub
 * (ADR 007). {@code synchronized}, because all connections use the same map.
 */
public abstract class ConnectedPlayers {

    /** @param lastSeenAt when the last connection ended, only of interest while none is open */
    private record Presence(int openConnections, Instant lastSeenAt) {}

    private final LobbyProperties properties;
    private final Clock clock;
    private final Map<UUID, Presence> presenceByUserId = new HashMap<>();

    protected ConnectedPlayers(LobbyProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
    }

    public synchronized void addConnection(UUID userId) {
        changeConnections(userId, 1);
    }

    public synchronized void removeConnection(UUID userId) {
        changeConnections(userId, -1);
    }

    private void changeConnections(UUID userId, int difference) {
        presenceByUserId.merge(
                userId,
                new Presence(difference, clock.instant()),
                (current, change) ->
                        new Presence(current.openConnections() + change.openConnections(), change.lastSeenAt()));
    }

    /** Short interruptions do not count, because every connection has to be renewed after a minute. */
    public synchronized Set<UUID> findUserIds() {
        var latestMissing = clock.instant().minus(properties.reconnectPeriod());
        presenceByUserId
                .values()
                .removeIf(presence -> presence.openConnections() <= 0
                        && !presence.lastSeenAt().isAfter(latestMissing));
        return Set.copyOf(presenceByUserId.keySet());
    }
}
