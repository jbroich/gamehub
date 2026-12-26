package dev.gamehub.registry.game;

import java.util.Collection;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface GameImageRepository extends Repository<GameImage, UUID> {

    GameImage save(GameImage image);

    Optional<GameImage> findByGameId(UUID gameId);

    /** Without loading the images themselves. */
    @Query("select image.gameId from GameImage image where image.gameId in :gameIds")
    Set<UUID> findGameIdsWithImage(Collection<UUID> gameIds);
}
