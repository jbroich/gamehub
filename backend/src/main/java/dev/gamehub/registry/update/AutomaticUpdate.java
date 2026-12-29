package dev.gamehub.registry.update;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.registry.game.Game;
import dev.gamehub.registry.game.GameProblems;
import dev.gamehub.registry.game.GameRepository;
import dev.gamehub.registry.game.GameVersion;
import dev.gamehub.registry.game.GameVersionRepository;
import dev.gamehub.registry.game.UpdateProblem;
import dev.gamehub.registry.game.VersionStatus;
import dev.gamehub.registry.image.ImageReference;
import dev.gamehub.registry.image.ImageRegistryClient;
import dev.gamehub.registry.image.RegistryProperties;
import dev.gamehub.registry.image.ResolvedImage;
import java.time.Clock;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Lets a game use the latest image behind its tag, if an admin allowed that once and for all. A new image becomes a
 * version of its own, so sessions that are already running keep theirs. See ADR 023.
 */
@Component
public class AutomaticUpdate {

    private static final Logger log = LoggerFactory.getLogger(AutomaticUpdate.class);

    private final GameRepository gameRepository;
    private final GameVersionRepository versionRepository;
    private final ImageRegistryClient imageRegistryClient;
    private final RegistryProperties registryProperties;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    AutomaticUpdate(
            GameRepository gameRepository,
            GameVersionRepository versionRepository,
            ImageRegistryClient imageRegistryClient,
            RegistryProperties registryProperties,
            TransactionTemplate transactionTemplate,
            Clock clock) {
        this.gameRepository = gameRepository;
        this.versionRepository = versionRepository;
        this.imageRegistryClient = imageRegistryClient;
        this.registryProperties = registryProperties;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock;
    }

    /**
     * Does nothing if the game has no automatic updates. Whatever is wrong with the new image, the game stays playable
     * with the one it has.
     */
    public void updateGame(UUID gameId) {
        var activeVersion = gameRepository
                .findById(gameId)
                .filter(AutomaticUpdate::isUpdatable)
                .flatMap(game -> versionRepository.findById(game.getActiveVersionId()));
        if (activeVersion.isEmpty()) return;

        Optional<ResolvedImage> latestImage;
        try {
            // Outside of a transaction, because the image registry may take a while to answer.
            latestImage = imageRegistryClient.resolveImage(
                    ImageReference.parse(activeVersion.get().getImageReference()));
        } catch (ProblemException exception) {
            log.warn("Game {} starts without looking for an update: {}", gameId, exception.getMessage());
            return;
        }
        transactionTemplate.executeWithoutResult(
                transaction -> useImage(gameId, activeVersion.get().getId(), latestImage));
    }

    private static boolean isUpdatable(Game game) {
        return game.hasAutomaticUpdates() && game.isPublished();
    }

    private void useImage(UUID gameId, UUID checkedVersionId, Optional<ResolvedImage> latestImage) {
        var game = gameRepository.findByIdForUpdate(gameId).orElseThrow(GameProblems::createGameNotFound);
        // Somebody was faster: another start, an approval, a withdrawal, or an admin who turned the updates off.
        if (!isUpdatable(game) || !checkedVersionId.equals(game.getActiveVersionId())) return;

        var problem = findProblem(latestImage);
        game.setUpdateProblem(problem.orElse(null));
        if (problem.isPresent()) return;

        var activeVersion =
                versionRepository.findById(checkedVersionId).orElseThrow(GameProblems::createVersionNotFound);
        var usableImage = latestImage.orElseThrow();
        if (usableImage.digest().equals(activeVersion.getImageDigest())) return;
        findOrCreateVersion(activeVersion, usableImage).ifPresent(version -> game.activateVersion(version.getId()));
    }

    private Optional<UpdateProblem> findProblem(Optional<ResolvedImage> latestImage) {
        if (latestImage.isEmpty()) return Optional.of(UpdateProblem.IMAGE_MISSING);
        return registryProperties.findMissingPlatforms(latestImage.get()).isEmpty()
                ? Optional.empty()
                : Optional.of(UpdateProblem.PLATFORM_MISSING);
    }

    /** Returns nothing if this image was withdrawn or rejected. Otherwise, the next start would bring it right back. */
    private Optional<GameVersion> findOrCreateVersion(GameVersion activeVersion, ResolvedImage latestImage) {
        var now = clock.instant();
        var versionsWithImage =
                versionRepository.findByGameIdAndImageDigest(activeVersion.getGameId(), latestImage.digest());
        if (versionsWithImage.stream().anyMatch(AutomaticUpdate::isUnwanted)) return Optional.empty();
        // The developer went back to an earlier image. Another submitted version may have other settings.
        var knownVersion = versionsWithImage.stream()
                .filter(version -> version.getStatus() == VersionStatus.APPROVED)
                .filter(version -> version.getSubmittedVersion().equals(activeVersion.getSubmittedVersion()))
                .findFirst();
        knownVersion.ifPresent(version -> version.approveAgain(now));
        return knownVersion.or(
                () -> Optional.of(versionRepository.saveAndFlush(activeVersion.createUpdate(latestImage, now))));
    }

    private static boolean isUnwanted(GameVersion version) {
        return version.getStatus() == VersionStatus.RETIRED || version.getStatus() == VersionStatus.REJECTED;
    }
}
