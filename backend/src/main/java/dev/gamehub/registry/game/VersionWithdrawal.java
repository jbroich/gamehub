package dev.gamehub.registry.game;

import dev.gamehub.registry.image.ImageAvailability;
import dev.gamehub.registry.image.ImageReference;
import dev.gamehub.registry.image.ImageRegistryClient;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** Takes an approved version back. If it is the one that is played, the version approved before it takes over. */
@Component
public class VersionWithdrawal {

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

    public void withdrawVersion(UUID versionId) {
        var availabilityByVersionId = new HashMap<UUID, ImageAvailability>();
        while (true) {
            var versionToCheck = transactionTemplate.execute(
                    transaction -> withdrawOrFindUncheckedVersion(versionId, availabilityByVersionId));
            if (versionToCheck.isEmpty()) return;
            // Outside of the transaction, because the image registry may take a while to answer.
            availabilityByVersionId.put(versionToCheck.get().getId(), checkAvailability(versionToCheck.get()));
        }
    }

    /**
     * Withdraws the version, or returns the one that would take over if its image has not been checked yet. In that
     * case nothing changes. Which version is next in line is only certain while the game is locked.
     */
    private Optional<GameVersion> withdrawOrFindUncheckedVersion(
            UUID versionId, Map<UUID, ImageAvailability> availabilityByVersionId) {
        var game = gameRepository.findByVersionIdForUpdate(versionId).orElseThrow(GameProblems::createVersionNotFound);
        var version = versionRepository.findById(versionId).orElseThrow(GameProblems::createVersionNotFound);
        if (versionId.equals(game.getActiveVersionId())) {
            var successor = findOtherApprovedVersions(game.getId(), versionId).stream()
                    .filter(candidate -> availabilityByVersionId.get(candidate.getId()) != ImageAvailability.MISSING)
                    .findFirst();
            if (successor.isPresent()
                    && !availabilityByVersionId.containsKey(successor.get().getId())) {
                return successor;
            }
            game.activateVersion(successor.map(GameVersion::getId).orElse(null));
        }
        version.withdraw();
        return Optional.empty();
    }

    /**
     * If the image registry does not answer, the version takes over anyway: that is still better than keeping a broken
     * one.
     */
    private ImageAvailability checkAvailability(GameVersion version) {
        return imageRegistryClient.checkAvailability(
                ImageReference.parse(version.getImageReference()), version.getImageDigest(), version.hasPrivateImage());
    }

    private List<GameVersion> findOtherApprovedVersions(UUID gameId, UUID versionId) {
        return versionRepository.findByGameIdAndStatusOrderByReviewedAtDesc(gameId, VersionStatus.APPROVED).stream()
                .filter(version -> !version.getId().equals(versionId))
                .toList();
    }
}
