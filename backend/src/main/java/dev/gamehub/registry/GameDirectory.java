package dev.gamehub.registry;

import dev.gamehub.registry.game.Game;
import dev.gamehub.registry.game.GameImageRepository;
import dev.gamehub.registry.game.GameProblems;
import dev.gamehub.registry.game.GameRepository;
import dev.gamehub.registry.game.GameVersion;
import dev.gamehub.registry.game.GameVersionRepository;
import dev.gamehub.registry.game.VersionStatus;
import dev.gamehub.registry.manifest.ManifestValidator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** What other modules may know about games. */
@Component
public class GameDirectory {

    private final GameRepository gameRepository;
    private final GameVersionRepository versionRepository;
    private final GameImageRepository imageRepository;
    private final ManifestValidator manifestValidator;

    GameDirectory(
            GameRepository gameRepository,
            GameVersionRepository versionRepository,
            GameImageRepository imageRepository,
            ManifestValidator manifestValidator) {
        this.gameRepository = gameRepository;
        this.versionRepository = versionRepository;
        this.imageRepository = imageRepository;
        this.manifestValidator = manifestValidator;
    }

    /** Refuses with {@code GAME_NOT_FOUND} if the game is not in the catalog. */
    @Transactional(readOnly = true)
    public GameSummary getPlayableGame(String slug) {
        // The slug comes from the caller and may contain characters that PostgreSQL refuses.
        return Optional.ofNullable(slug)
                .filter(manifestValidator::isValidSlug)
                .flatMap(gameRepository::findBySlug)
                .filter(Game::isPublished)
                .map(this::describeGame)
                .orElseThrow(GameProblems::createGameNotFound);
    }

    /** Also describes a game that cannot be played anymore, as long as it had an approved version at some point. */
    @Transactional(readOnly = true)
    public GameSummary getGame(UUID gameId) {
        return gameRepository.findById(gameId).map(this::describeGame).orElseThrow(GameProblems::createGameNotFound);
    }

    private GameSummary describeGame(Game game) {
        var version = findActiveOrLastVersion(game).orElseThrow(GameProblems::createGameNotFound);
        // Players can only load the image while the game is in the catalog.
        var hasImage = game.isPublished()
                && !imageRepository.findGameIdsWithImage(List.of(game.getId())).isEmpty();
        return new GameSummary(
                game.getId(),
                game.getSlug(),
                version.getName(),
                version.getMinPlayers(),
                version.getMaxPlayers(),
                hasImage,
                game.isPublished());
    }

    private Optional<GameVersion> findActiveOrLastVersion(Game game) {
        if (game.getActiveVersionId() != null) return versionRepository.findById(game.getActiveVersionId());
        return versionRepository
                .findByGameIdAndStatusOrderByReviewedAtDesc(game.getId(), VersionStatus.RETIRED)
                .stream()
                .findFirst();
    }
}
