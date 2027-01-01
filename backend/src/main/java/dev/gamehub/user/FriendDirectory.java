package dev.gamehub.user;

import dev.gamehub.user.friend.FriendService;
import java.util.Collection;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Who is friends with whom, for other modules. */
@Component
public class FriendDirectory {

    private final FriendService friendService;

    FriendDirectory(FriendService friendService) {
        this.friendService = friendService;
    }

    public Friendships findFriendships(UUID userId) {
        return friendService.findFriendships(userId);
    }

    /** Everybody who is friends with at least one of these players. */
    public Set<UUID> findFriendsOf(Collection<UUID> userIds) {
        return friendService.findFriendsOf(userIds);
    }
}
