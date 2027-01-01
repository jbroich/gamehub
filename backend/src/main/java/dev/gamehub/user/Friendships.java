package dev.gamehub.user;

import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

/**
 * @param received who asks this player, without requests that the player has declined
 * @param sent whom this player asks, also if they have declined
 */
public record Friendships(Set<UUID> friends, Set<UUID> received, Set<UUID> sent) {

    public Set<UUID> findAllUserIds() {
        var userIds = new HashSet<>(friends);
        userIds.addAll(received);
        userIds.addAll(sent);
        return userIds;
    }
}
