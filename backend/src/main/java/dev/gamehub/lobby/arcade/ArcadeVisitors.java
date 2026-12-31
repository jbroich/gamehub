package dev.gamehub.lobby.arcade;

import dev.gamehub.lobby.arcade.Walk.Place;
import dev.gamehub.lobby.state.ConnectedPlayers;
import dev.gamehub.lobby.state.LobbyProperties;
import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

/** Remembers who has the arcade open right now, where they walk and what they do. */
@Component
public class ArcadeVisitors extends ConnectedPlayers {

    /** @param count of all gestures since the player came */
    record LatestGesture(@Nullable Gesture gesture, long count) {

        static final LatestGesture NONE = new LatestGesture(null, 0);
    }

    private final Map<UUID, Walk> walksByUserId = new HashMap<>();
    private final Map<UUID, LatestGesture> gesturesByUserId = new HashMap<>();

    ArcadeVisitors(LobbyProperties properties, Clock clock) {
        super(properties, clock);
    }

    /** Returns whether it worked: only whoever is in the arcade can walk there. */
    synchronized boolean startWalk(UUID userId, Walk walk) {
        if (!findUserIds().contains(userId)) return false;
        walksByUserId.put(userId, walk);
        return true;
    }

    /** Returns whether it worked, for the same reason as {@link #startWalk}. */
    synchronized boolean makeGesture(UUID userId, Gesture gesture) {
        if (!findUserIds().contains(userId)) return false;
        gesturesByUserId.merge(
                userId,
                new LatestGesture(gesture, 1),
                (previous, first) -> new LatestGesture(gesture, previous.count() + 1));
        return true;
    }

    synchronized Map<UUID, LatestGesture> findGestures() {
        gesturesByUserId.keySet().retainAll(findUserIds());
        return Map.copyOf(gesturesByUserId);
    }

    /** Everybody stands at the entrance until they walk. */
    synchronized Map<UUID, Walk> findWalks() {
        var userIds = findUserIds();
        walksByUserId.keySet().retainAll(userIds);
        var walks = new HashMap<UUID, Walk>();
        for (var userId : userIds) {
            walks.put(
                    userId,
                    walksByUserId.getOrDefault(userId, new Walk(Place.ENTRANCE, Place.ENTRANCE, Instant.EPOCH)));
        }
        return walks;
    }
}
