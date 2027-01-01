package dev.gamehub.user.friend;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface FriendshipRepository extends Repository<Friendship, UUID> {

    @Query("""
            select friendship from Friendship friendship
            where friendship.requesterId = :userId or friendship.addresseeId = :userId""")
    List<Friendship> findByUserId(UUID userId);

    @Query("""
            select friendship.addresseeId from Friendship friendship
            where friendship.acceptedAt is not null and friendship.requesterId in :userIds
            union
            select friendship.requesterId from Friendship friendship
            where friendship.acceptedAt is not null and friendship.addresseeId in :userIds""")
    List<UUID> findFriendIds(Collection<UUID> userIds);

    /**
     * Does nothing if there is a friendship or request already, no matter from whom. If the other one asks at the same
     * time, it waits for them. The lock keeps their account from disappearing in between.
     */
    @Modifying
    @Query(nativeQuery = true, value = """
            insert into user_account.friendship (id, requester_id, addressee_id, requested_at)
            select :id, :requesterId, app_user.id, :requestedAt
            from user_account.app_user where app_user.id = :addresseeId for key share
            on conflict do nothing""")
    int insertIfMissing(UUID id, UUID requesterId, UUID addresseeId, Instant requestedAt);

    /** Also if they had declined before. Returns 0 if the other one has not asked. */
    @Modifying
    @Query("""
            update Friendship friendship set friendship.acceptedAt = :acceptedAt, friendship.declinedAt = null
            where friendship.requesterId = :requesterId and friendship.addresseeId = :addresseeId
                and friendship.acceptedAt is null""")
    int accept(UUID requesterId, UUID addresseeId, Instant acceptedAt);

    @Modifying
    @Query("""
            update Friendship friendship set friendship.declinedAt = :declinedAt
            where friendship.requesterId = :requesterId and friendship.addresseeId = :addresseeId
                and friendship.acceptedAt is null and friendship.declinedAt is null""")
    int decline(UUID requesterId, UUID addresseeId, Instant declinedAt);

    /** The end of a friendship, or of a request from this player. */
    @Modifying
    @Query("""
            delete from Friendship friendship
            where (friendship.requesterId = :userId and friendship.addresseeId = :otherUserId)
                or (friendship.requesterId = :otherUserId and friendship.addresseeId = :userId
                    and friendship.acceptedAt is not null)""")
    int delete(UUID userId, UUID otherUserId);

    @Modifying
    @Query("""
            delete from Friendship friendship
            where friendship.requesterId = :userId or friendship.addresseeId = :userId""")
    void deleteByUserId(UUID userId);
}
