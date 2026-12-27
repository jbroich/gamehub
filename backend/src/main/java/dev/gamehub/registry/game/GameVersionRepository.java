package dev.gamehub.registry.game;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface GameVersionRepository extends Repository<GameVersion, UUID> {

    /** Writes right away, so that a version that already exists is noticed here. */
    GameVersion saveAndFlush(GameVersion version);

    Optional<GameVersion> findById(UUID id);

    Optional<GameVersion> findByGameIdAndVersion(UUID gameId, String version);

    boolean existsByGameIdAndVersion(UUID gameId, String version);

    List<GameVersion> findByStatusOrderBySubmittedAt(VersionStatus status);

    List<GameVersion> findByGameIdInOrderBySubmittedAtDesc(Collection<UUID> gameIds);

    List<GameVersion> findByIdIn(Collection<UUID> ids);

    /** The version approved last comes first. */
    List<GameVersion> findByGameIdAndStatusOrderByReviewedAtDesc(UUID gameId, VersionStatus status);

    List<GameVersion> findByGameIdAndImageDigest(UUID gameId, String imageDigest);

    /** Of all versions that players could play at some point. What was approved last comes first. */
    @Query("""
            select new dev.gamehub.registry.game.AchievementRow(version.gameId, version.id, achievement)
            from GameVersion version join version.achievements achievement
            where version.gameId in :gameIds and version.status in (APPROVED, RETIRED)
            order by version.reviewedAt desc, version.id, index(achievement)""")
    List<AchievementRow> findPlayedAchievements(Collection<UUID> gameIds);

    @Modifying
    @Query("update GameVersion version set version.submittedBy = null where version.submittedBy = :userId")
    void removeSubmitter(UUID userId);

    @Modifying
    @Query("update GameVersion version set version.reviewedBy = null where version.reviewedBy = :userId")
    void removeReviewer(UUID userId);
}
