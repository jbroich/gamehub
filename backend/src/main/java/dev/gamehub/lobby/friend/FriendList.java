package dev.gamehub.lobby.friend;

import java.util.List;
import java.util.UUID;

/**
 * @param friends first those who are online, then those who play, then everybody else
 * @param received who asks this player
 * @param sent whom this player asks and who has not agreed yet
 */
public record FriendList(List<Friend> friends, List<FriendRequest> received, List<FriendRequest> sent) {

    public record Friend(UUID userId, String displayName, Presence presence) {}

    public record FriendRequest(UUID userId, String displayName) {}

    /** In the order in which they are shown. Whoever hides that they are online is always offline here. */
    public enum Presence {
        ONLINE,
        IN_GAME,
        OFFLINE
    }
}
