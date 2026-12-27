package dev.gamehub.registry.game;

import dev.gamehub.registry.manifest.ManifestAchievement;
import java.util.UUID;

/** One achievement in one version of a game. */
public record AchievementRow(UUID gameId, UUID versionId, ManifestAchievement achievement) {}
