package dev.gamehub.registry;

import dev.gamehub.registry.game.AchievementRow;
import dev.gamehub.registry.game.Game;
import dev.gamehub.registry.game.GameImageRepository;
import dev.gamehub.registry.game.GameProblems;
import dev.gamehub.registry.game.GameRepository;
import dev.gamehub.registry.game.GameVersionRepository;
import dev.gamehub.registry.manifest.ManifestValidator;
import dev.gamehub.registry.update.AutomaticUpdate;
import java.time.Duration;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** What other modules may know about games. */
@Component
public class GameDirectory {

    private final GameRepository gameRepository;
    private final GameVersionRepository versionRepository;
    private final GameImageRepository imageRepository;
    private final ManifestValidator manifestValidator;
    private final AutomaticUpdate automaticUpdate;

    GameDirectory(
            GameRepository gameRepository,
            GameVersionRepository versionRepository,
            GameImageRepository imageRepository,
            ManifestValidator manifestValidator,
            AutomaticUpdate automaticUpdate) {
        this.gameRepository = gameRepository;
        this.versionRepository = versionRepository;
        this.imageRepository = imageRepository;
        this.manifestValidator = manifestValidator;
        this.automaticUpdate = automaticUpdate;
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

    /**
     * What players can achieve in these games, or could at some point, because nobody loses what they have. First those
     * of the current version in the order of its manifest. Games without any are missing.
     */
    @Transactional(readOnly = true)
    public Map<UUID, List<GameAchievement>> findAchievements(Collection<UUID> gameIds) {
        var rowsByGameId = versionRepository.findPlayedAchievements(gameIds).stream()
                .collect(Collectors.groupingBy(AchievementRow::gameId));
        return gameRepository.findByIdIn(rowsByGameId.keySet()).stream()
                .collect(Collectors.toMap(
                        Game::getId, game -> describeAchievements(game, rowsByGameId.get(game.getId()))));
    }

    private static List<GameAchievement> describeAchievements(Game game, List<AchievementRow> rows) {
        Predicate<AchievementRow> isCurrent = row -> row.versionId().equals(game.getLastActiveVersionId());
        var achievementsById = new LinkedHashMap<String, GameAchievement>();
        Stream.concat(rows.stream().filter(isCurrent), rows.stream().filter(isCurrent.negate()))
                .forEach(row -> achievementsById.putIfAbsent(
                        row.achievement().id(),
                        new GameAchievement(
                                row.achievement().id(),
                                row.achievement().name(),
                                row.achievement().description(),
                                isCurrent.test(row))));
        return List.copyOf(achievementsById.values());
    }

    /**
     * Looks for a newer image, if an admin allowed automatic updates for this game. To be called before a session
     * starts and outside of a transaction, because it asks the image registry.
     */
    @Transactional(propagation = Propagation.NEVER)
    public void updateGame(UUID gameId) {
        automaticUpdate.updateGame(gameId);
    }

    /** The version that new sessions use. Refuses with {@code GAME_NOT_PLAYABLE} if there is none. */
    @Transactional(readOnly = true)
    public GameVersionSummary getPlayableVersion(UUID gameId) {
        return gameRepository
                .findById(gameId)
                .filter(Game::isPublished)
                .map(game -> describeVersion(game, game.getActiveVersionId()))
                .orElseThrow(GameProblems::createGameNotPlayable);
    }

    /** Also describes a version that was withdrawn, because running sessions keep it. */
    @Transactional(readOnly = true)
    public GameVersionSummary getVersion(UUID gameId, UUID versionId) {
        return gameRepository
                .findById(gameId)
                .map(game -> describeVersion(game, versionId))
                .orElseThrow(GameProblems::createGameNotFound);
    }

    /** Also for a version that was withdrawn after a session started with it. */
    @Transactional(readOnly = true)
    public InstanceRequirements getInstanceRequirements(UUID versionId) {
        var version = versionRepository.findById(versionId).orElseThrow(GameProblems::createVersionNotFound);
        return new InstanceRequirements(
                version.getImageReference(),
                version.getImageDigest(),
                version.hasPrivateImage(),
                version.getPort(),
                version.getHealthEndpoint(),
                version.getCpuMillis(),
                version.getMemoryMib());
    }

    private GameVersionSummary describeVersion(Game game, UUID versionId) {
        var version = versionRepository.findById(versionId).orElseThrow(GameProblems::createVersionNotFound);
        return new GameVersionSummary(
                version.getId(),
                game.getId(),
                game.getSlug(),
                version.getVersion(),
                version.getMinPlayers(),
                version.getMaxPlayers(),
                Duration.ofMinutes(version.getMaxDurationMinutes()),
                version.allowsLateJoin());
    }

    private GameSummary describeGame(Game game) {
        var version = Optional.ofNullable(game.getLastActiveVersionId())
                .flatMap(versionRepository::findById)
                .orElseThrow(GameProblems::createGameNotFound);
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
}
