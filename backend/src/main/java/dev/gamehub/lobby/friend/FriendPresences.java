package dev.gamehub.lobby.friend;

import dev.gamehub.lobby.call.InvisiblePlayerRepository;
import dev.gamehub.lobby.call.OnlinePlayers;
import dev.gamehub.lobby.friend.FriendList.Friend;
import dev.gamehub.lobby.friend.FriendList.FriendRequest;
import dev.gamehub.lobby.friend.FriendList.Presence;
import dev.gamehub.lobby.state.LobbyRepository;
import dev.gamehub.user.FriendDirectory;
import dev.gamehub.user.UserDirectory;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Tells players which of their friends are online. See ADR 043. */
@Component
public class FriendPresences {

    private final OnlinePlayers onlinePlayers;
    private final InvisiblePlayerRepository invisiblePlayerRepository;
    private final LobbyRepository lobbyRepository;
    private final FriendDirectory friendDirectory;
    private final UserDirectory userDirectory;

    /** What the friends of everybody have been told. Whoever is offline is missing. */
    private Map<UUID, Presence> toldPresences = Map.of();

    FriendPresences(
            OnlinePlayers onlinePlayers,
            InvisiblePlayerRepository invisiblePlayerRepository,
            LobbyRepository lobbyRepository,
            FriendDirectory friendDirectory,
            UserDirectory userDirectory) {
        this.onlinePlayers = onlinePlayers;
        this.invisiblePlayerRepository = invisiblePlayerRepository;
        this.lobbyRepository = lobbyRepository;
        this.friendDirectory = friendDirectory;
        this.userDirectory = userDirectory;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public FriendList describeFriends(UUID userId) {
        var friendships = friendDirectory.findFriendships(userId);
        var displayNames = userDirectory.findDisplayNames(friendships.findAllUserIds());
        var presences = findPresences();
        var friends = friendships.friends().stream()
                .filter(displayNames::containsKey)
                .map(friendId -> new Friend(
                        friendId, displayNames.get(friendId), presences.getOrDefault(friendId, Presence.OFFLINE)))
                .sorted(Comparator.comparing(Friend::presence)
                        .thenComparing(Friend::displayName, String.CASE_INSENSITIVE_ORDER))
                .toList();
        return new FriendList(
                friends,
                describeRequests(friendships.received(), displayNames),
                describeRequests(friendships.sent(), displayNames));
    }

    private static List<FriendRequest> describeRequests(Collection<UUID> userIds, Map<UUID, String> displayNames) {
        return userIds.stream()
                .filter(displayNames::containsKey)
                .map(userId -> new FriendRequest(userId, displayNames.get(userId)))
                .sorted(Comparator.comparing(FriendRequest::displayName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    /**
     * Whose friends have to be told something new since the last call. Every page connects again each minute, and hardly
     * ever anything has changed then.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public synchronized Set<UUID> findPlayersWithNews() {
        var presences = findPresences();
        var changedUserIds = new HashSet<>(presences.keySet());
        changedUserIds.addAll(toldPresences.keySet());
        changedUserIds.removeIf(userId -> presences.get(userId) == toldPresences.get(userId));
        var playersWithNews = friendDirectory.findFriendsOf(changedUserIds);
        toldPresences = presences;
        return playersWithNews;
    }

    private Map<UUID, Presence> findPresences() {
        var presences = new HashMap<UUID, Presence>();
        onlinePlayers.findUserIds().forEach(userId -> presences.put(userId, Presence.ONLINE));
        // Games open in the same tab, so whoever plays has no page of the hub open.
        lobbyRepository.findMemberIdsInGame().forEach(userId -> presences.put(userId, Presence.IN_GAME));
        presences.keySet().removeAll(invisiblePlayerRepository.findInvisible(presences.keySet()));
        return presences;
    }
}
