package dev.gamehub.lobby.arcade;

import dev.gamehub.lobby.arcade.Walk.Place;
import dev.gamehub.lobby.state.ConnectedPlayers;
import dev.gamehub.lobby.state.LobbyProperties;
import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Remembers who has the arcade open right now, and where they walk. */
@Component
public class ArcadeVisitors extends ConnectedPlayers {

    private final Map<UUID, Walk> walksByUserId = new HashMap<>();

    ArcadeVisitors(LobbyProperties properties, Clock clock) {
        super(properties, clock);
    }

    /** Returns whether it worked: only whoever is in the arcade can walk there. */
    synchronized boolean startWalk(UUID userId, Walk walk) {
        if (!findUserIds().contains(userId)) return false;
        walksByUserId.put(userId, walk);
        return true;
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
