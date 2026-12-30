package dev.gamehub.registry;

import java.time.Duration;
import java.util.UUID;

/**
 * What a session has to know about the version it plays.
 *
 * @param slug identifies the game. It is the ID in the manifest.
 * @param version the number in the manifest, for example {@code 1.0.0}
 * @param lateJoin whether players can still join while a session is active
 */
public record GameVersionSummary(
        UUID id,
        UUID gameId,
        String slug,
        String version,
        int minPlayers,
        int maxPlayers,
        Duration maxDuration,
        boolean lateJoin) {}
