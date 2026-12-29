package dev.gamehub.registry.developer;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.registry.game.Description;
import dev.gamehub.registry.game.Game;
import dev.gamehub.registry.game.GameDetails;
import dev.gamehub.registry.game.GameImage;
import dev.gamehub.registry.game.GameImageRepository;
import dev.gamehub.registry.game.GameOverview;
import dev.gamehub.registry.game.GameProblems;
import dev.gamehub.registry.game.GameRepository;
import dev.gamehub.registry.game.GameVersion;
import dev.gamehub.registry.game.GameVersionRepository;
import dev.gamehub.registry.game.PreviewImage;
import dev.gamehub.registry.game.VersionDetails;
import dev.gamehub.registry.game.VersionWithdrawal;
import dev.gamehub.registry.image.ImageRegistryClient;
import dev.gamehub.registry.image.RegistryProperties;
import dev.gamehub.registry.image.ResolvedImage;
import dev.gamehub.registry.manifest.Manifest;
import dev.gamehub.registry.manifest.ManifestValidator;
import dev.gamehub.user.UserDirectory;
import java.time.Clock;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;

/** What developers do with their own games. */
@Service
class DeveloperGameService {

    private final GameRepository gameRepository;
    private final GameVersionRepository versionRepository;
    private final GameImageRepository imageRepository;
    private final GameOverview gameOverview;
    private final VersionWithdrawal versionWithdrawal;
    private final ManifestValidator manifestValidator;
    private final ImageRegistryClient imageRegistryClient;
    private final RegistryProperties registryProperties;
    private final UserDirectory userDirectory;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    DeveloperGameService(
            GameRepository gameRepository,
            GameVersionRepository versionRepository,
            GameImageRepository imageRepository,
            GameOverview gameOverview,
            VersionWithdrawal versionWithdrawal,
            ManifestValidator manifestValidator,
            ImageRegistryClient imageRegistryClient,
            RegistryProperties registryProperties,
            UserDirectory userDirectory,
            TransactionTemplate transactionTemplate,
            Clock clock) {
        this.gameRepository = gameRepository;
        this.versionRepository = versionRepository;
        this.imageRepository = imageRepository;
        this.gameOverview = gameOverview;
        this.versionWithdrawal = versionWithdrawal;
        this.manifestValidator = manifestValidator;
        this.imageRegistryClient = imageRegistryClient;
        this.registryProperties = registryProperties;
        this.userDirectory = userDirectory;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    List<GameDetails> findOwnGames(String keycloakSubject) {
        var userId = userDirectory.getUserId(keycloakSubject);
        return gameOverview.describeGames(gameRepository.findByOwnerUserIdOrderBySlug(userId));
    }

    void createGame(String keycloakSubject, String slug, String enteredDescription) {
        if (!manifestValidator.isValidSlug(slug)) {
            throw new ProblemException(
                    HttpStatus.BAD_REQUEST,
                    "SLUG_INVALID",
                    "A slug has 3 to 40 lowercase letters, digits and single hyphens and starts with a letter");
        }
        var description = parseDescription(enteredDescription);
        var userId = userDirectory.getUserId(keycloakSubject);
        try {
            gameRepository.saveAndFlush(new Game(slug, description, userId, clock.instant()));
        } catch (DataIntegrityViolationException exception) {
            throw new ProblemException(HttpStatus.CONFLICT, "SLUG_TAKEN", "Another game already has this slug");
        }
    }

    @Transactional
    void changeDescription(String keycloakSubject, String slug, String enteredDescription) {
        var game = lockOwnGame(keycloakSubject, slug);
        game.changeDescription(parseDescription(enteredDescription));
    }

    @Transactional
    void changeImage(String keycloakSubject, String slug, byte[] content) {
        var game = lockOwnGame(keycloakSubject, slug);
        var previewImage = PreviewImage.parse(content)
                .orElseThrow(() -> new ProblemException(
                        HttpStatus.BAD_REQUEST,
                        "IMAGE_INVALID",
                        "A preview image is a PNG, JPEG or WebP file with at most 1 MB"));
        imageRepository.save(new GameImage(game.getId(), previewImage, clock.instant()));
    }

    /**
     * Asks the image registry between two transactions, because it may take a while to answer. With automatic updates,
     * the version is approved right away, unless its image could be the private one of somebody else.
     */
    VersionDetails submitVersion(String keycloakSubject, String slug, JsonNode manifestContent) {
        var userId = userDirectory.getUserId(keycloakSubject);
        var game = requireOwner(gameRepository.findBySlug(slug).orElseThrow(GameProblems::createGameNotFound), userId);
        var manifest = checkManifest(game, manifestContent);
        var image = resolveImage(manifest);
        return transactionTemplate.execute(transaction -> {
            // Checks again, because the account may have been deleted in the meantime.
            var lockedGame = lockOwnGame(keycloakSubject, slug);
            if (versionRepository.existsByGameIdAndVersion(lockedGame.getId(), manifest.version())) {
                throw createVersionExists();
            }
            var version = new GameVersion(lockedGame.getId(), manifest, image, userId, clock.instant());
            if (!lockedGame.hasAutomaticUpdates() || hasUnknownPrivateImage(lockedGame, version)) {
                return VersionDetails.describe(versionRepository.saveAndFlush(version));
            }
            version.approveAutomatically(clock.instant());
            versionRepository.saveAndFlush(version);
            lockedGame.setUpdateProblem(null);
            lockedGame.activateVersion(version.getId());
            return VersionDetails.describe(version);
        });
    }

    /**
     * The hub can read the private images of all developers, so nobody else would notice if one of them submitted the
     * image of another. See ADR 033.
     */
    private boolean hasUnknownPrivateImage(Game game, GameVersion version) {
        if (!version.hasPrivateImage()) return false;
        return Optional.ofNullable(game.getActiveVersionId())
                .flatMap(versionRepository::findById)
                .filter(version::isFromSamePackage)
                .isEmpty();
    }

    void withdrawVersion(String keycloakSubject, String slug, String versionNumber) {
        var userId = userDirectory.getUserId(keycloakSubject);
        var game = requireOwner(gameRepository.findBySlug(slug).orElseThrow(GameProblems::createGameNotFound), userId);
        var version = versionRepository
                .findByGameIdAndVersion(game.getId(), versionNumber)
                .orElseThrow(GameProblems::createVersionNotFound);
        versionWithdrawal.withdrawVersion(version.getId());
    }

    private Manifest checkManifest(Game game, JsonNode manifestContent) {
        var invalidFields = manifestValidator.findInvalidFields(manifestContent, game.getSlug());
        if (!invalidFields.isEmpty()) throw GameProblems.createManifestInvalid(invalidFields);
        var manifest = manifestValidator.parseManifest(manifestContent);
        if (versionRepository.existsByGameIdAndVersion(game.getId(), manifest.version())) throw createVersionExists();
        return manifest;
    }

    private static ProblemException createVersionExists() {
        return GameProblems.createManifestInvalid("version", "was already submitted, every submission needs a new one");
    }

    private ResolvedImage resolveImage(Manifest manifest) {
        var image = imageRegistryClient
                .resolveImage(manifest.parseImageReference())
                .orElseThrow(() ->
                        GameProblems.createManifestInvalid("image", "does not exist, or the hub may not read it"));
        var missingPlatforms = registryProperties.findMissingPlatforms(image);
        if (!missingPlatforms.isEmpty()) {
            throw GameProblems.createManifestInvalid(
                    "image", "does not support " + String.join(", ", missingPlatforms));
        }
        return image;
    }

    private Game lockOwnGame(String keycloakSubject, String slug) {
        var userId = userDirectory.getUserId(keycloakSubject);
        return requireOwner(
                gameRepository.findBySlugForUpdate(slug).orElseThrow(GameProblems::createGameNotFound), userId);
    }

    private static Game requireOwner(Game game, UUID userId) {
        if (!game.isOwnedBy(userId)) {
            throw new ProblemException(
                    HttpStatus.FORBIDDEN, "NOT_YOUR_GAME", "Only the developer of this game can change it");
        }
        return game;
    }

    private static Description parseDescription(String enteredDescription) {
        return Description.parse(enteredDescription)
                .orElseThrow(() -> new ProblemException(
                        HttpStatus.BAD_REQUEST,
                        "DESCRIPTION_INVALID",
                        "A description is plain text with at most 500 characters"));
    }
}
