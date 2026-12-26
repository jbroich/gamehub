package dev.gamehub.registry.game;

public enum VersionStatus {
    SUBMITTED,
    APPROVED,
    REJECTED,
    /** Was approved, but has been withdrawn. */
    RETIRED
}
