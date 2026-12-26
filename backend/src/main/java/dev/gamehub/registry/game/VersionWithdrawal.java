package dev.gamehub.registry.game;

import dev.gamehub.registry.image.ImageAvailability;
import dev.gamehub.registry.image.ImageReference;
import dev.gamehub.registry.image.ImageRegistryClient;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** Takes an approved version back. If it is the one that is played, the version approved before it takes over. */
@Component
class VersionWithdrawal {

    private final GameRepository gameRepository;
    private final GameVersionRepository versionRepository;
    private final ImageRegistryClient imageRegistryClient;
    private final TransactionTemplate transactionTemplate;

    VersionWithdrawal(
            GameRepository gameRepository,
            GameVersionRepository versionRepository,
            ImageRegistryClient imageRegistryClient,
            TransactionTemplate transactionTemplate) {
        this.gameRepository = gameRepository;
        this.versionRepository = versionRepository;
        this.imageRegistryClient = imageRegistryClient;
        this.transactionTemplate = transactionTemplate;
    }

    void withdrawVersion(UUID versionId) {
        var version = versionRepository.findById(versionId).orElseThrow(GameProblems::createVersionNotFound);
        // Asks the image registry before the transaction, because it may take a while to answer.
        var versionIdsWithoutImage = findVersionIdsWithoutImage(version);
        transactionTemplate.executeWithoutResult(transaction -> {
            var game =
                    gameRepository.findByVersionIdForUpdate(versionId).orElseThrow(GameProblems::createVersionNotFound);
            versionRepository
                    .findById(versionId)
                    .orElseThrow(GameProblems::createVersionNotFound)
                    .withdraw();
            if (versionId.equals(game.getActiveVersionId())) {
                game.activateVersion(findOtherApprovedVersions(game.getId(), versionId).stream()
                        .map(GameVersion::getId)
                        .filter(otherVersionId -> !versionIdsWithoutImage.contains(otherVersionId))
                        .findFirst()
                        .orElse(null));
            }
        });
    }

    /**
     * The versions that come first in line, but whose image was deleted. If the image registry does not answer, the
     * version counts as available: that is still better than keeping a broken one.
     */
    private Set<UUID> findVersionIdsWithoutImage(GameVersion withdrawnVersion) {
        var versionIdsWithoutImage = new HashSet<UUID>();
        for (var candidate : findOtherApprovedVersions(withdrawnVersion.getGameId(), withdrawnVersion.getId())) {
            var availability = imageRegistryClient.checkAvailability(
                    ImageReference.parse(candidate.getImageReference()), candidate.getImageDigest());
            if (availability != ImageAvailability.MISSING) break;
            versionIdsWithoutImage.add(candidate.getId());
        }
        return versionIdsWithoutImage;
    }

    private List<GameVersion> findOtherApprovedVersions(UUID gameId, UUID versionId) {
        return versionRepository.findByGameIdAndStatusOrderByReviewedAtDesc(gameId, VersionStatus.APPROVED).stream()
                .filter(version -> !version.getId().equals(versionId))
                .toList();
    }
}
