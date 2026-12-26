package dev.gamehub.registry.image;

public enum ImageAvailability {
    AVAILABLE,
    /** Deleted, no longer public, or in a registry that is no longer allowed. */
    MISSING,
    /** The image registry did not answer. */
    UNKNOWN
}
