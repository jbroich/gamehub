package dev.gamehub.registry.game;

import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * A game as its developer and admins see it.
 *
 * @param developerName null once the developer deleted their account
 * @param activeVersion the version that is played, or empty if there is none
 * @param automaticUpdates whether new images and new versions need no approval
 * @param updateProblem why the latest image is not used, or null if there is nothing wrong with it
 * @param versions the version submitted last comes first
 */
public record GameDetails(
        String slug,
        String description,
        @Nullable String developerName,
        boolean hasImage,
        GameStatus status,
        String activeVersion,
        boolean automaticUpdates,
        @Nullable UpdateProblem updateProblem,
        List<VersionDetails> versions) {}
