package dev.gamehub.lobby.call;

import java.util.Collection;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface InvisiblePlayerRepository extends Repository<InvisiblePlayer, UUID> {

    boolean existsByUserId(UUID userId);

    @Query("select player.userId from InvisiblePlayer player where player.userId in :userIds")
    Set<UUID> findInvisible(Collection<UUID> userIds);

    /** Safe to repeat. */
    @Modifying
    @Query(
            nativeQuery = true,
            value = "insert into lobby.invisible_player (user_id) values (:userId) on conflict do nothing")
    void hide(UUID userId);

    @Modifying
    @Query("delete from InvisiblePlayer player where player.userId = :userId")
    void show(UUID userId);
}
