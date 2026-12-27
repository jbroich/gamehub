package dev.gamehub.registry.game;

/** Why an automatic update could not use the image that is behind the tag now. */
public enum UpdateProblem {
    /** Deleted, or no longer public. */
    IMAGE_MISSING,
    /** Built for some of the required platforms only. */
    PLATFORM_MISSING
}
