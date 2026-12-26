package dev.gamehub.orchestrator;

/** An instance cannot be started, and trying again would not help. */
public class InstanceStartException extends RuntimeException {

    public enum Reason {
        /** There is no room for another instance. */
        CAPACITY_EXHAUSTED,
        IMAGE_UNAVAILABLE
    }

    private final Reason reason;

    public InstanceStartException(Reason reason, String message) {
        super(message);
        this.reason = reason;
    }

    public Reason getReason() {
        return reason;
    }
}
