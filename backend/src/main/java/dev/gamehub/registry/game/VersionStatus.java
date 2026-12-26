package dev.gamehub.registry.game;

enum VersionStatus {
    SUBMITTED,
    APPROVED,
    REJECTED,
    /** Was approved, but has been withdrawn. */
    RETIRED
}
