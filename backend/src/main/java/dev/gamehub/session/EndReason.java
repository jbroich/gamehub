package dev.gamehub.session;

/** Why a session ended without a result. */
public enum EndReason {
    /** There is no room for another instance at the moment. */
    CAPACITY_EXHAUSTED,
    /** The image of the game could not be loaded. */
    IMAGE_UNAVAILABLE,
    /** The instance did not get ready in time. */
    START_TIMEOUT,
    INSTANCE_CRASHED,
    /** The game did not send a sign of life for too long. */
    HEARTBEAT_LOST,
    /** The game took longer than its manifest allows. */
    MAX_DURATION_REACHED,
    /** Nobody opened the game. */
    NOBODY_JOINED,
    CANCELLED_BY_HOST,
    CANCELLED_BY_ADMIN,
    /** The game itself found that there is nothing to rank, for example because too few players joined. */
    ABORTED_BY_GAME
}
