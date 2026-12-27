package dev.gamehub.registry.review;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.platform.VisibleText;
import dev.gamehub.registry.game.Game;
import dev.gamehub.registry.game.GameDetails;
import dev.gamehub.registry.game.GameOverview;
import dev.gamehub.registry.game.GameProblems;
import dev.gamehub.registry.game.GameRepository;
import dev.gamehub.registry.game.GameStatus;
import dev.gamehub.registry.game.GameVersion;
import dev.gamehub.registry.game.GameVersionRepository;
import dev.gamehub.registry.game.VersionDetails;
import dev.gamehub.registry.game.VersionStatus;
import dev.gamehub.user.UserDirectory;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** What admins decide about games. */
@Service
class ReviewService {

    private static final int MAX_REASON_LENGTH = 500;

    private final GameRepository gameRepository;
    private final GameVersionRepository versionRepository;
    private final GameOverview gameOverview;
    private final UserDirectory userDirectory;
    private final Clock clock;

    ReviewService(
            GameRepository gameRepository,
            GameVersionRepository versionRepository,
            GameOverview gameOverview,
            UserDirectory userDirectory,
            Clock clock) {
        this.gameRepository = gameRepository;
        this.versionRepository = versionRepository;
        this.gameOverview = gameOverview;
        this.userDirectory = userDirectory;
        this.clock = clock;
    }

    /**
     * @param slug the game the version belongs to
     * @param developerName null once the developer deleted their account
     */
    record ReviewedVersion(String slug, @Nullable String developerName, VersionDetails version) {}

    @Transactional(readOnly = true)
    List<GameDetails> findAllGames() {
        return gameOverview.describeGames(gameRepository.findAllByOrderBySlug());
    }

    @Transactional(readOnly = true)
    List<ReviewedVersion> findVersions(VersionStatus status) {
        var gamesById = gameRepository.findAllByOrderBySlug().stream()
                .collect(Collectors.toMap(Game::getId, Function.identity()));
        var developerNames = gameOverview.findDeveloperNames(gamesById.values());
        return versionRepository.findByStatusOrderBySubmittedAt(status).stream()
                .map(version -> new ReviewedVersion(
                        gamesById.get(version.getGameId()).getSlug(),
                        developerNames.get(version.getGameId()),
                        VersionDetails.describe(version)))
                .toList();
    }

    /** From now on, new sessions use this version. */
    @Transactional
    void approveVersion(String keycloakSubject, UUID versionId) {
        var game = lockGameOf(versionId);
        getVersion(versionId).approve(userDirectory.getUserId(keycloakSubject), clock.instant());
        game.activateVersion(versionId);
    }

    @Transactional
    void rejectVersion(String keycloakSubject, UUID versionId, String enteredReason) {
        var reason = enteredReason == null ? "" : enteredReason.strip();
        var isReadable = VisibleText.isCompletelyVisible(reason.replaceAll("[\\r\\n]", ""));
        if (reason.isEmpty() || reason.codePointCount(0, reason.length()) > MAX_REASON_LENGTH || !isReadable) {
            throw new ProblemException(
                    HttpStatus.BAD_REQUEST, "REASON_INVALID", "A rejection needs a reason with at most 500 characters");
        }
        lockGameOf(versionId);
        getVersion(versionId).reject(userDirectory.getUserId(keycloakSubject), clock.instant(), reason);
    }

    @Transactional
    void changeGameStatus(String slug, GameStatus newStatus) {
        gameRepository
                .findBySlugForUpdate(slug)
                .orElseThrow(GameProblems::createGameNotFound)
                .changeStatus(newStatus);
    }

    /** From then on, new images and new versions of this game need no approval anymore, or again. */
    @Transactional
    void changeAutomaticUpdates(String slug, boolean automaticUpdates) {
        gameRepository
                .findBySlugForUpdate(slug)
                .orElseThrow(GameProblems::createGameNotFound)
                .changeAutomaticUpdates(automaticUpdates);
    }

    private Game lockGameOf(UUID versionId) {
        return gameRepository.findByVersionIdForUpdate(versionId).orElseThrow(GameProblems::createVersionNotFound);
    }

    private GameVersion getVersion(UUID versionId) {
        return versionRepository.findById(versionId).orElseThrow(GameProblems::createVersionNotFound);
    }
}
