package dev.gamehub.registry.game;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/** Puts games together with everything that belongs to them, with one query for each table. */
@Component
public class GameOverview {

    private final GameVersionRepository versionRepository;
    private final GameImageRepository imageRepository;

    GameOverview(GameVersionRepository versionRepository, GameImageRepository imageRepository) {
        this.versionRepository = versionRepository;
        this.imageRepository = imageRepository;
    }

    public List<GameDetails> describeGames(List<Game> games) {
        var gameIds = games.stream().map(Game::getId).toList();
        var versionsByGameId = versionRepository.findByGameIdInOrderBySubmittedAtDesc(gameIds).stream()
                .collect(Collectors.groupingBy(GameVersion::getGameId));
        var gameIdsWithImage = imageRepository.findGameIdsWithImage(gameIds);
        return games.stream()
                .map(game -> describeGame(
                        game,
                        versionsByGameId.getOrDefault(game.getId(), List.of()),
                        gameIdsWithImage.contains(game.getId())))
                .toList();
    }

    private static GameDetails describeGame(Game game, List<GameVersion> versions, boolean hasImage) {
        return new GameDetails(
                game.getSlug(),
                game.getDescription(),
                hasImage,
                game.getStatus(),
                findVersionNumber(versions, game.getActiveVersionId()),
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
