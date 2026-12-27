package dev.gamehub.statistics.shop;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface WardrobeRepository extends Repository<Wardrobe, UUID> {

    Optional<Wardrobe> findByUserId(UUID userId);

    List<Wardrobe> findByUserIdIn(Collection<UUID> userIds);

    /** Safe to repeat. Waits for whoever creates or deletes the same one right now. */
    @Modifying
    @Query(
            nativeQuery = true,
            value = "insert into statistics.wardrobe (user_id) values (:userId) on conflict do nothing")
    void createIfMissing(UUID userId);

    /** Until the end of the transaction. Otherwise, two purchases at once could spend the same volts. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select wardrobe from Wardrobe wardrobe where wardrobe.userId = :userId")
    Wardrobe lock(UUID userId);

    /** The purchases go with it. */
    @Modifying
    @Query(nativeQuery = true, value = "delete from statistics.wardrobe where user_id = :userId")
    void delete(UUID userId);
}
