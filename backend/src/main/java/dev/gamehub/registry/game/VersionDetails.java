package dev.gamehub.registry.game;

import dev.gamehub.registry.manifest.ManifestAchievement;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * A version as developers and admins see it.
 *
 * @param reviewNote why the version was rejected, otherwise empty
 */
public record VersionDetails(
        UUID id,
        String version,
        String name,
        VersionStatus status,
        String imageReference,
        String imageDigest,
        int minPlayers,
        int maxPlayers,
        int port,
        String healthEndpoint,
        int cpuMillis,
        int memoryMib,
        int maxDurationMinutes,
        List<ManifestAchievement> achievements,
        Instant submittedAt,
        String reviewNote) {

    public static VersionDetails describe(GameVersion version) {
        return new VersionDetails(
                version.getId(),
                version.getVersion(),
                version.getName(),
                version.getStatus(),
                version.getImageReference(),
                version.getImageDigest(),
                version.getMinPlayers(),
                version.getMaxPlayers(),
                version.getPort(),
                version.getHealthEndpoint(),
                version.getCpuMillis(),
                version.getMemoryMib(),
                version.getMaxDurationMinutes(),
                version.getAchievements(),
                version.getSubmittedAt(),
                version.getReviewNote() == null ? "" : version.getReviewNote());
    }
}
