package dev.gamehub.lobby.state;

import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Remembers who has a lobby open right now. In memory is enough, because there is only one hub (ADR 007). A player is
 * in one lobby at most, so it does not matter which one. {@code synchronized}, because all connections use the same map.
 */
@Component
public class LobbyPresence {

    /** @param lastSeenAt when the last connection ended, only of interest while none is open */
    private record Presence(int openConnections, Instant lastSeenAt) {}

    private final LobbyProperties properties;
    private final Clock clock;
    private final Instant hubStartedAt;
    private final Map<UUID, Presence> presenceByUserId = new HashMap<>();

    LobbyPresence(LobbyProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
        this.hubStartedAt = clock.instant();
    }

    public synchronized void addConnection(UUID userId) {
        changeConnections(userId, 1);
    }

    public synchronized void removeConnection(UUID userId) {
        changeConnections(userId, -1);
        var latestMissing = getLatestMissing();
        // Nobody stays in memory.
        presenceByUserId
                .values()
                .removeIf(presence -> presence.openConnections() == 0
                        && !presence.lastSeenAt().isAfter(latestMissing));
    }

    private void changeConnections(UUID userId, int difference) {
        presenceByUserId.merge(
                userId,
                new Presence(difference, clock.instant()),
                (current, change) ->
                        new Presence(current.openConnections() + change.openConnections(), change.lastSeenAt()));
    }

    /** @param joinedAt when the player joined the lobby, because the page needs a moment to connect */
    public boolean isConnected(UUID userId, Instant joinedAt) {
        return hasOpenConnection(userId) || isStillExpected(userId, joinedAt);
    }

    private synchronized boolean hasOpenConnection(UUID userId) {
        var presence = presenceByUserId.get(userId);
        return presence != null && presence.openConnections() > 0;
    }

    /** Whether the player has no connection, but had one or started the lobby only a moment ago. */
    public synchronized boolean isStillExpected(UUID userId, Instant joinedAt) {
        if (hasOpenConnection(userId)) return false;
        var latestMissing = getLatestMissing();
        var presence = presenceByUserId.get(userId);
        return hasJustJoined(joinedAt)
                // After a restart, everyone has to connect again.
                || hubStartedAt.isAfter(latestMissing)
                || (presence != null && presence.lastSeenAt().isAfter(latestMissing));
    }

    /** Whether the player joined the lobby only a moment ago, so that they cannot have forgotten it. */
    public boolean hasJustJoined(Instant joinedAt) {
        return joinedAt.isAfter(getLatestMissing());
    }

    /** Whoever was last seen at this time or before counts as gone. */
    private Instant getLatestMissing() {
        return clock.instant().minus(properties.reconnectPeriod());
    }
}
