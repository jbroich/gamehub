package dev.gamehub.registry.catalog;

import dev.gamehub.registry.game.Game;
import dev.gamehub.registry.game.GameImage;
import dev.gamehub.registry.game.GameImageRepository;
import dev.gamehub.registry.game.GameOverview;
import dev.gamehub.registry.game.GameProblems;
import dev.gamehub.registry.game.GameRepository;
import dev.gamehub.registry.game.GameVersion;
import dev.gamehub.registry.game.GameVersionRepository;
import dev.gamehub.user.UserDirectory;
import java.util.Comparator;
import java.util.List;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The games everyone can see: approved and not disabled. */
@Service
class CatalogService {

    private final GameRepository gameRepository;
    private final GameVersionRepository versionRepository;
    private final GameImageRepository imageRepository;
    private final GameOverview gameOverview;
    private final UserDirectory userDirectory;

    CatalogService(
            GameRepository gameRepository,
            GameVersionRepository versionRepository,
            GameImageRepository imageRepository,
            GameOverview gameOverview,
            UserDirectory userDirectory) {
        this.gameOverview = gameOverview;
        this.gameRepository = gameRepository;
        this.versionRepository = versionRepository;
        this.imageRepository = imageRepository;
        this.userDirectory = userDirectory;
    }

    /** @param developerName null once the developer deleted their account */
    record CatalogGame(
            String slug,
            String name,
            String description,
            @Nullable String developerName,
            boolean hasImage,
            String version,
            int minPlayers,
            int maxPlayers) {}

    @Transactional(readOnly = true)
    List<CatalogGame> findGames() {
        var publishedGames = gameRepository.findAllByOrderBySlug().stream()
                .filter(Game::isPublished)
                .toList();
        return describeGames(publishedGames).stream()
                .sorted(Comparator.comparing(CatalogGame::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    @Transactional(readOnly = true)
    CatalogGame getGame(String slug) {
        var game =
                gameRepository.findBySlug(slug).filter(Game::isPublished).orElseThrow(GameProblems::createGameNotFound);
        return describeGames(List.of(game)).getFirst();
    }

    /** Before the approval, only the developer and admins can see the image. */
    @Transactional(readOnly = true)
    GameImage getImage(String slug, Viewer viewer) {
        var game = gameRepository.findBySlug(slug).orElseThrow(GameProblems::createGameNotFound);
        if (!game.isPublished() && !viewer.isAdmin() && !isDeveloperOf(game, viewer)) {
            throw GameProblems.createGameNotFound();
        }
        return imageRepository.findByGameId(game.getId()).orElseThrow(GameProblems::createGameNotFound);
    }

    /** @param keycloakSubject null for visitors who are not logged in */
    record Viewer(String keycloakSubject, boolean isAdmin) {}

    private boolean isDeveloperOf(Game game, Viewer viewer) {
        return viewer.keycloakSubject() != null && game.isOwnedBy(userDirectory.getUserId(viewer.keycloakSubject()));
    }

    private List<CatalogGame> describeGames(List<Game> games) {
        var versionsById = versionRepository
                .findByIdIn(games.stream().map(Game::getActiveVersionId).toList())
                .stream()
                .collect(Collectors.toMap(GameVersion::getId, Function.identity()));
        var gameIdsWithImage = imageRepository.findGameIdsWithImage(
                games.stream().map(Game::getId).toList());
        var developerNames = gameOverview.findDeveloperNames(games);
        return games.stream()
                .map(game -> describeGame(
                        game,
                        developerNames.get(game.getId()),
                        versionsById.get(game.getActiveVersionId()),
                        gameIdsWithImage.contains(game.getId())))
                .toList();
    }

    private static CatalogGame describeGame(
            Game game, @Nullable String developerName, GameVersion activeVersion, boolean hasImage) {
        return new CatalogGame(
                game.getSlug(),
                activeVersion.getName(),
                game.getDescription(),
                developerName,
                hasImage,
                activeVersion.getVersion(),
                activeVersion.getMinPlayers(),
                activeVersion.getMaxPlayers());
    }
}
