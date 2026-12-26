package dev.gamehub.registry.game;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.registry.manifest.Manifest;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.springframework.http.HttpStatus;

/** One submitted manifest together with the exact image it stood for. Only the review changes it. */
@Entity
@Table(schema = "registry", name = "game_version")
class GameVersion {

    @Id
    private UUID id;

    private UUID gameId;
    private String version;
    private String name;
    private String contractVersion;
    private String imageReference;
    private String imageDigest;
    private int minPlayers;
    private int maxPlayers;
    private int port;
    private String healthEndpoint;
    private int cpuMillis;
    private int memoryMib;
    private int maxDurationMinutes;

    @Enumerated(EnumType.STRING)
    private VersionStatus status;

    private UUID submittedBy;
    private Instant submittedAt;
    private UUID reviewedBy;
    private Instant reviewedAt;
    private String reviewNote;

    protected GameVersion() {}

    GameVersion(UUID gameId, Manifest manifest, String imageDigest, UUID submittedBy, Instant submittedAt) {
        this.id = UUID.randomUUID();
        this.gameId = gameId;
        this.version = manifest.version();
        this.name = manifest.gameName();
        this.contractVersion = manifest.contractVersion();
        this.imageReference = manifest.image();
        this.imageDigest = imageDigest;
        this.minPlayers = manifest.minPlayers();
        this.maxPlayers = manifest.maxPlayers();
        this.port = manifest.port();
        this.healthEndpoint = manifest.healthEndpoint();
        this.cpuMillis = manifest.cpuMillis();
        this.memoryMib = manifest.memoryMib();
        this.maxDurationMinutes = manifest.maxDurationMinutes();
        this.status = VersionStatus.SUBMITTED;
        this.submittedBy = submittedBy;
        // As exact as the database, so that the answer to the submission does not differ from later ones.
        this.submittedAt = submittedAt.truncatedTo(ChronoUnit.MICROS);
    }

    void approve(UUID adminUserId, Instant now) {
        requireStatus(VersionStatus.SUBMITTED);
        status = VersionStatus.APPROVED;
        reviewedBy = adminUserId;
        reviewedAt = now;
    }

    void reject(UUID adminUserId, Instant now, String reason) {
        requireStatus(VersionStatus.SUBMITTED);
        status = VersionStatus.REJECTED;
        reviewedBy = adminUserId;
        reviewedAt = now;
        reviewNote = reason;
    }

    void withdraw() {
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

    UUID getId() {
        return id;
    }

    UUID getGameId() {
        return gameId;
    }

    String getVersion() {
        return version;
    }

    String getName() {
        return name;
    }

    String getImageReference() {
        return imageReference;
    }

    String getImageDigest() {
        return imageDigest;
    }

    int getMinPlayers() {
        return minPlayers;
    }

    int getMaxPlayers() {
        return maxPlayers;
    }

    int getPort() {
        return port;
    }

    String getHealthEndpoint() {
        return healthEndpoint;
    }

    int getCpuMillis() {
        return cpuMillis;
    }

    int getMemoryMib() {
        return memoryMib;
    }

    int getMaxDurationMinutes() {
        return maxDurationMinutes;
    }

    VersionStatus getStatus() {
        return status;
    }

    Instant getSubmittedAt() {
        return submittedAt;
    }

    String getReviewNote() {
        return reviewNote;
    }
}
