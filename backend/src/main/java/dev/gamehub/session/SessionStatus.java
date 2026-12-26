package dev.gamehub.session;

/** See ARCHITECTURE.md 5.1. The last three are final. */
public enum SessionStatus {
    /** The instance is being started. Nobody can enter yet. */
    STARTING,
    RUNNING,
    /** The game reported a result. */
    COMPLETED,
    /** The instance never got ready. */
    FAILED,
    /** Ended without a result. */
    ABORTED;

    public boolean isFinal() {
        return this == COMPLETED || this == FAILED || this == ABORTED;
    }
}
