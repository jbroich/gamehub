package dev.gamehub.lobby.push;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface PushSubscriptionRepository extends Repository<PushSubscription, UUID> {

    List<PushSubscription> findByUserId(UUID userId);

    @Query("select distinct subscription.userId from PushSubscription subscription")
    Set<UUID> findUserIds();

    /** A browser belongs to whoever used it last, so that nobody receives the calls of somebody else. */
    @Modifying
    @Query(nativeQuery = true, value = """
            insert into lobby.push_subscription (id, user_id, endpoint, public_key, auth_secret, created_at)
            values (:id, :userId, :endpoint, :publicKey, :authSecret, :now)
            on conflict (endpoint) do update
                set user_id = excluded.user_id, public_key = excluded.public_key, auth_secret = excluded.auth_secret""")
    void save(UUID id, UUID userId, String endpoint, byte[] publicKey, byte[] authSecret, Instant now);

    /** Without this, somebody could store as many as they want. */
    @Modifying
    @Query(nativeQuery = true, value = """
            delete from lobby.push_subscription where id in (
                select id from lobby.push_subscription where user_id = :userId
                order by created_at desc, id offset :maxDevices)""")
    void deleteOldest(UUID userId, int maxDevices);

    @Modifying
    @Query("delete from PushSubscription subscription"
            + " where subscription.userId = :userId and subscription.endpoint = :endpoint")
    void delete(UUID userId, String endpoint);

    @Modifying
    @Query("delete from PushSubscription subscription where subscription.endpoint = :endpoint")
    void deleteByEndpoint(String endpoint);

    @Modifying
    @Query("delete from PushSubscription subscription where subscription.userId = :userId")
    void deleteByUserId(UUID userId);
}
