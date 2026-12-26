package dev.gamehub.registry;

import java.util.UUID;

/**
 * What other modules may know about a game. Name and numbers come from its active version.
 *
 * @param hasImage whether players can load the preview image
 * @param playable whether the game is approved and not disabled. Otherwise, name and numbers come from the version that
 *     was active before.
 */
public record GameSummary(
        UUID id, String slug, String name, int minPlayers, int maxPlayers, boolean hasImage, boolean playable) {}
