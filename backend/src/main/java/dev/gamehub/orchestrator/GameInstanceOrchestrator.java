package dev.gamehub.orchestrator;

import java.util.List;

/**
 * Starts and stops instances, wherever they run. Every method can be repeated at any time, and none of them waits for
 * an instance: loading an image may take minutes, and the caller takes care of all sessions one after the other.
 */
public interface GameInstanceOrchestrator {

    /**
     * Creates whatever is missing of the instance.
     *
     * @throws InstanceStartException if trying again is pointless
     */
    void ensureStarted(InstanceSpec spec);

    /** Removes everything that belongs to the instance. Succeeds if there is nothing. */
    void ensureStopped(SessionId sessionId);

    /**
     * All instances of the hub, also those it has forgotten. Fails if it cannot find out, because a missing entry means
     * that the instance no longer exists.
     */
    List<InstanceSnapshot> listInstances();
}
