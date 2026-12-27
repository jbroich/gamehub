package dev.gamehub.registry.game;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface GameRepository extends Repository<Game, UUID> {

    /** Writes right away, so that a slug that is already taken is noticed here. */
    Game saveAndFlush(Game game);

    Optional<Game> findById(UUID id);

    Optional<Game> findBySlug(String slug);

    /** Lets changes to the same game and its versions happen one after the other. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select game from Game game where game.slug = :slug")
    Optional<Game> findBySlugForUpdate(String slug);

    /** Like {@link #findBySlugForUpdate}. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select game from Game game where game.id = :id")
    Optional<Game> findByIdForUpdate(UUID id);

    /** Like {@link #findBySlugForUpdate}, for the game a version belongs to. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select game from Game game
            where game.id = (select version.gameId from GameVersion version where version.id = :versionId)""")
    Optional<Game> findByVersionIdForUpdate(UUID versionId);

    List<Game> findAllByOrderBySlug();

    List<Game> findByIdIn(Collection<UUID> ids);

    List<Game> findByOwnerUserIdOrderBySlug(UUID ownerUserId);

    /** The admin trusted this developer with updates, not whoever has the image afterwards. */
    @Modifying
    @Query("""
            update Game game
            set game.ownerUserId = null, game.automaticUpdates = false, game.updateProblem = null
            where game.ownerUserId = :userId""")
    void removeOwner(UUID userId);
}
