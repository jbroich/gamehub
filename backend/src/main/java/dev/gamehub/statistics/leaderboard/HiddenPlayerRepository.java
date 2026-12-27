package dev.gamehub.statistics.leaderboard;

import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface HiddenPlayerRepository extends Repository<HiddenPlayer, UUID> {

    boolean existsByUserId(UUID userId);

    @Query("select hiddenPlayer.userId from HiddenPlayer hiddenPlayer")
    Set<UUID> findUserIds();

    /** Safe to repeat. */
    @Modifying
    @Query(
            nativeQuery = true,
            value = "insert into statistics.hidden_player (user_id) values (:userId) on conflict do nothing")
    void hide(UUID userId);

    @Modifying
    @Query("delete from HiddenPlayer hiddenPlayer where hiddenPlayer.userId = :userId")
    void show(UUID userId);
}
