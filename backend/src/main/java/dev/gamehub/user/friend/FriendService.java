package dev.gamehub.user.friend;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.user.AccountDeleted;
import dev.gamehub.user.Friendships;
import dev.gamehub.user.FriendshipsChanged;
import dev.gamehub.user.profile.ProfileService;
import java.time.Clock;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Players become friends if one asks and the other one agrees. See ADR 043. */
@Service
public class FriendService {

    private final FriendshipRepository friendshipRepository;
    private final ProfileService profileService;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;

    FriendService(
            FriendshipRepository friendshipRepository,
            ProfileService profileService,
            ApplicationEventPublisher eventPublisher,
            Clock clock) {
        this.friendshipRepository = friendshipRepository;
        this.profileService = profileService;
        this.eventPublisher = eventPublisher;
        this.clock = clock;
    }

    record FoundPlayer(UUID userId, String displayName) {}

    @Transactional(readOnly = true)
    public Friendships findFriendships(UUID userId) {
        var friends = new HashSet<UUID>();
        var received = new HashSet<UUID>();
        var sent = new HashSet<UUID>();
        for (var friendship : friendshipRepository.findByUserId(userId)) {
            var otherUserId = friendship.getOtherUserId(userId);
            if (friendship.isAccepted()) friends.add(otherUserId);
            else if (friendship.isRequestedBy(userId)) sent.add(otherUserId);
            else if (!friendship.isDeclined()) received.add(otherUserId);
        }
        return new Friendships(friends, received, sent);
    }

    @Transactional(readOnly = true)
    public Set<UUID> findFriendsOf(Collection<UUID> userIds) {
        return userIds.isEmpty() ? Set.of() : Set.copyOf(friendshipRepository.findFriendIds(userIds));
    }

    /** Names are not unique, so there can be several. */
    @Transactional(readOnly = true)
    List<FoundPlayer> findPlayers(String keycloakSubject, String displayName) {
        var userId = profileService.getUserId(keycloakSubject);
        return profileService.findUserIdsByDisplayName(displayName).entrySet().stream()
                .filter(player -> !player.getKey().equals(userId))
                .map(player -> new FoundPlayer(player.getKey(), player.getValue()))
                .sorted(Comparator.comparing(FoundPlayer::displayName).thenComparing(FoundPlayer::userId))
                .toList();
    }

    /** Asks the other player, or agrees if they have asked already. Safe to repeat. */
    @Transactional
    void addFriend(String keycloakSubject, UUID otherUserId) {
        var userId = profileService.getUserId(keycloakSubject);
        if (userId.equals(otherUserId)) {
            throw new ProblemException(HttpStatus.CONFLICT, "FRIEND_IS_SELF", "Nobody can be friends with themselves");
        }
        if (profileService.findDisplayNames(List.of(otherUserId)).isEmpty()) {
            throw new ProblemException(HttpStatus.NOT_FOUND, "PLAYER_NOT_FOUND", "There is no such player");
        }
        var now = clock.instant();
        var changedRows = friendshipRepository.accept(otherUserId, userId, now);
        if (changedRows == 0) {
            changedRows = friendshipRepository.insertIfMissing(UUID.randomUUID(), userId, otherUserId, now);
        }
        // The other one was faster by a moment, so both want it.
        if (changedRows == 0) changedRows = friendshipRepository.accept(otherUserId, userId, now);
        if (changedRows > 0) publishChange(userId, otherUserId);
    }

    /**
     * Ends a friendship, takes back a request or declines one. Safe to repeat. Whoever is declined does not learn about
     * it: for them, it looks as if nobody has answered yet.
     */
    @Transactional
    void removeFriend(String keycloakSubject, UUID otherUserId) {
        var userId = profileService.getUserId(keycloakSubject);
        var changedRows = friendshipRepository.decline(otherUserId, userId, clock.instant())
                + friendshipRepository.delete(userId, otherUserId);
        if (changedRows > 0) publishChange(userId, otherUserId);
    }

    private void publishChange(UUID userId, UUID otherUserId) {
        eventPublisher.publishEvent(new FriendshipsChanged(userId));
        eventPublisher.publishEvent(new FriendshipsChanged(otherUserId));
    }

    /** Within the transaction that deletes the account. */
    @EventListener
    void removeReferences(AccountDeleted event) {
        findFriendships(event.userId())
                .findAllUserIds()
                .forEach(userId -> eventPublisher.publishEvent(new FriendshipsChanged(userId)));
        friendshipRepository.deleteByUserId(event.userId());
    }
}
