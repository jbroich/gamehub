package dev.gamehub.registry.game;

import java.util.List;

/**
 * A game as its developer and admins see it.
 *
 * @param activeVersion the version that is played, or empty if there is none
 * @param versions the version submitted last comes first
 */
public record GameDetails(
        String slug,
        String description,
        boolean hasImage,
        GameStatus status,
        String activeVersion,
        List<VersionDetails> versions) {}
