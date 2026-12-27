package dev.gamehub.registry.game;

import dev.gamehub.user.UserDirectory;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

/** Puts games together with everything that belongs to them, with one query for each table. */
@Component
public class GameOverview {

    private final GameVersionRepository versionRepository;
    private final GameImageRepository imageRepository;
    private final UserDirectory userDirectory;

    GameOverview(
            GameVersionRepository versionRepository, GameImageRepository imageRepository, UserDirectory userDirectory) {
        this.userDirectory = userDirectory;
        this.versionRepository = versionRepository;
        this.imageRepository = imageRepository;
    }

    public List<GameDetails> describeGames(List<Game> games) {
        var gameIds = games.stream().map(Game::getId).toList();
        var versionsByGameId = versionRepository.findByGameIdInOrderBySubmittedAtDesc(gameIds).stream()
                .collect(Collectors.groupingBy(GameVersion::getGameId));
        var gameIdsWithImage = imageRepository.findGameIdsWithImage(gameIds);
        var developerNames = findDeveloperNames(games);
        return games.stream()
                .map(game -> describeGame(
                        game,
                        developerNames.get(game.getId()),
                        versionsByGameId.getOrDefault(game.getId(), List.of()),
                        gameIdsWithImage.contains(game.getId())))
                .toList();
    }

    /** By the ID of the game. Games whose developer deleted their account are missing. */
    public Map<UUID, String> findDeveloperNames(Collection<Game> games) {
        var gamesWithOwner =
                games.stream().filter(game -> game.getOwnerUserId() != null).toList();
        var displayNames = userDirectory.findDisplayNames(
                gamesWithOwner.stream().map(Game::getOwnerUserId).collect(Collectors.toSet()));
        return gamesWithOwner.stream()
                .filter(game -> displayNames.containsKey(game.getOwnerUserId()))
                .collect(Collectors.toMap(Game::getId, game -> displayNames.get(game.getOwnerUserId())));
    }

    private static GameDetails describeGame(
            Game game, @Nullable String developerName, List<GameVersion> versions, boolean hasImage) {
        return new GameDetails(
                game.getSlug(),
                game.getDescription(),
                developerName,
                hasImage,
                game.getStatus(),
                findVersionNumber(versions, game.getActiveVersionId()),
                game.hasAutomaticUpdates(),
                game.getUpdateProblem(),
                versions.stream().map(VersionDetails::describe).toList());
    }

    private static String findVersionNumber(List<GameVersion> versions, UUID versionId) {
        return versions.stream()
                .filter(version -> version.getId().equals(versionId))
                .map(GameVersion::getVersion)
                .findFirst()
                .orElse("");
    }
}
