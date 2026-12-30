package dev.gamehub.registry.game;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.registry.image.ImageReference;
import dev.gamehub.registry.image.ResolvedImage;
import dev.gamehub.registry.manifest.Manifest;
import dev.gamehub.registry.manifest.ManifestAchievement;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;

/**
 * One submitted manifest together with the exact image it stood for. An automatic update is a version of its own, with
 * the same manifest and a newer image. Only the review changes a version.
 */
@Entity
@Table(schema = "registry", name = "game_version")
public class GameVersion {

    @Id
    private UUID id;

    private UUID gameId;
    private String version;
    private String name;
    private String contractVersion;
    private String imageReference;
    private String imageDigest;

    /** Whether the hub needs its login to load the image. */
    private boolean privateImage;

    private int minPlayers;
    private int maxPlayers;
    private int port;
    private String healthEndpoint;
    private int cpuMillis;
    private int memoryMib;
    private int maxDurationMinutes;

    /** Whether players can still join while a session is active. */
    private boolean lateJoin;

    @ElementCollection
    @CollectionTable(schema = "registry", name = "version_achievement", joinColumns = @JoinColumn(name = "version_id"))
    @OrderColumn(name = "position")
    private List<ManifestAchievement> achievements = new ArrayList<>();

    @Enumerated(EnumType.STRING)
    private VersionStatus status;

    private UUID submittedBy;
    private Instant submittedAt;
    private UUID reviewedBy;
    private Instant reviewedAt;
    private String reviewNote;

    /** Separates the submitted number from the image of an update. Submitted numbers never contain it. */
    private static final char UPDATE_SEPARATOR = '+';

    /** Enough to tell the images of one game apart. */
    private static final int DIGEST_LENGTH_IN_NUMBER = 12;

    protected GameVersion() {}

    public GameVersion(UUID gameId, Manifest manifest, ResolvedImage image, UUID submittedBy, Instant submittedAt) {
        this.id = UUID.randomUUID();
        this.gameId = gameId;
        this.version = manifest.version();
        this.name = manifest.gameName();
        this.contractVersion = manifest.contractVersion();
        this.imageReference = manifest.image();
        this.imageDigest = image.digest();
        this.privateImage = image.isPrivate();
        this.minPlayers = manifest.minPlayers();
        this.maxPlayers = manifest.maxPlayers();
        this.port = manifest.port();
        this.healthEndpoint = manifest.healthEndpoint();
        this.cpuMillis = manifest.cpuMillis();
        this.memoryMib = manifest.memoryMib();
        this.maxDurationMinutes = manifest.maxDurationMinutes();
        this.lateJoin = manifest.lateJoin();
        this.achievements = new ArrayList<>(manifest.achievements());
        this.status = VersionStatus.SUBMITTED;
        this.submittedBy = submittedBy;
        // As exact as the database, so that the answer to the submission does not differ from later ones.
        this.submittedAt = submittedAt.truncatedTo(ChronoUnit.MICROS);
    }

    /** The same manifest with a newer image. Counts as approved, because the admin allowed all updates. */
    public GameVersion createUpdate(ResolvedImage newImage, Instant now) {
        var newImageDigest = newImage.digest();
        var update = new GameVersion();
        update.id = UUID.randomUUID();
        update.gameId = gameId;
        update.version = getSubmittedVersion()
                + UPDATE_SEPARATOR
                + newImageDigest.substring(newImageDigest.indexOf(':') + 1).substring(0, DIGEST_LENGTH_IN_NUMBER);
        update.name = name;
        update.contractVersion = contractVersion;
        update.imageReference = imageReference;
        update.imageDigest = newImageDigest;
        update.privateImage = newImage.isPrivate();
        update.minPlayers = minPlayers;
        update.maxPlayers = maxPlayers;
        update.port = port;
        update.healthEndpoint = healthEndpoint;
        update.cpuMillis = cpuMillis;
        update.memoryMib = memoryMib;
        update.maxDurationMinutes = maxDurationMinutes;
        update.lateJoin = lateJoin;
        update.achievements = new ArrayList<>(achievements);
        update.status = VersionStatus.SUBMITTED;
        update.submittedBy = submittedBy;
        update.submittedAt = now.truncatedTo(ChronoUnit.MICROS);
        update.approveAutomatically(now);
        return update;
    }

    /** Without an admin, who allowed all versions of this game before. */
    public void approveAutomatically(Instant now) {
        approve(null, now);
    }

    /** Makes it the version approved last. */
    public void approveAgain(Instant now) {
        requireStatus(VersionStatus.APPROVED);
        reviewedAt = now;
    }

    public void approve(UUID adminUserId, Instant now) {
        requireStatus(VersionStatus.SUBMITTED);
        status = VersionStatus.APPROVED;
        reviewedBy = adminUserId;
        reviewedAt = now;
    }

    public void reject(UUID adminUserId, Instant now, String reason) {
        requireStatus(VersionStatus.SUBMITTED);
        status = VersionStatus.REJECTED;
        reviewedBy = adminUserId;
        reviewedAt = now;
        reviewNote = reason;
    }

    public void withdraw() {
        requireStatus(VersionStatus.APPROVED);
        status = VersionStatus.RETIRED;
    }

    private void requireStatus(VersionStatus requiredStatus) {
        if (status != requiredStatus) {
            throw new ProblemException(
                    HttpStatus.CONFLICT,
                    "VERSION_STATUS_CONFLICT",
                    "Only possible while the version is " + requiredStatus + ", but it is " + status);
        }
    }

    public UUID getId() {
        return id;
    }

    public UUID getGameId() {
        return gameId;
    }

    public String getVersion() {
        return version;
    }

    /** The number from the manifest, also for an update. */
    public String getSubmittedVersion() {
        var separatorIndex = version.indexOf(UPDATE_SEPARATOR);
        return separatorIndex < 0 ? version : version.substring(0, separatorIndex);
    }

    public String getName() {
        return name;
    }

    public String getImageReference() {
        return imageReference;
    }

    public String getImageDigest() {
        return imageDigest;
    }

    public boolean hasPrivateImage() {
        return privateImage;
    }

    /** Whether the images of both versions are in the same package, whatever their tags are. */
    public boolean isFromSamePackage(GameVersion otherVersion) {
        return ImageReference.parse(imageReference)
                .isFromSamePackage(ImageReference.parse(otherVersion.imageReference));
    }

    public int getMinPlayers() {
        return minPlayers;
    }

    public int getMaxPlayers() {
        return maxPlayers;
    }

    public int getPort() {
        return port;
    }

    public String getHealthEndpoint() {
        return healthEndpoint;
    }

    public int getCpuMillis() {
        return cpuMillis;
    }

    public int getMemoryMib() {
        return memoryMib;
    }

    public int getMaxDurationMinutes() {
        return maxDurationMinutes;
    }

    /** Whether players can still join while a session is active. */
    public boolean allowsLateJoin() {
        return lateJoin;
    }

    public List<ManifestAchievement> getAchievements() {
        return List.copyOf(achievements);
    }

    public VersionStatus getStatus() {
        return status;
    }

    public Instant getSubmittedAt() {
        return submittedAt;
    }

    public String getReviewNote() {
        return reviewNote;
    }
}
