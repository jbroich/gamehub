package dev.gamehub.registry.image;

public enum ImageAvailability {
    AVAILABLE,
    MISSING,
    /** The image registry did not answer. */
    UNKNOWN
}
