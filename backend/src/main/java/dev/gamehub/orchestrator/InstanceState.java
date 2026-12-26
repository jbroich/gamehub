package dev.gamehub.orchestrator;

public enum InstanceState {
    /** The start was interrupted, so something is missing. */
    INCOMPLETE,
    STARTING,
    /** Players can reach it under its public address. */
    READY,
    /** It has ended, whether or not it reported an error. It is never started again. */
    ENDED,
    IMAGE_UNAVAILABLE
}
