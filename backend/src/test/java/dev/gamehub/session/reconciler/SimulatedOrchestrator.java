package dev.gamehub.session.reconciler;

import dev.gamehub.orchestrator.GameInstanceOrchestrator;
import dev.gamehub.orchestrator.InstanceSnapshot;
import dev.gamehub.orchestrator.InstanceSpec;
import dev.gamehub.orchestrator.InstanceState;
import dev.gamehub.orchestrator.SessionId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Remembers instances instead of starting them. The test decides how they are doing. */
class SimulatedOrchestrator implements GameInstanceOrchestrator {

    /** The hub is gone from one moment to the next. Not an exception, so that nothing in the hub handles it. */
    static class HubCrash extends Error {}

    private final Map<SessionId, InstanceState> statesBySessionId = new HashMap<>();
    private final List<InstanceSpec> starts = new ArrayList<>();
    private RuntimeException failure;
    private int stepsUntilCrash = Integer.MAX_VALUE;

    /** Forgets everything of the previous test. */
    void reset() {
        statesBySessionId.clear();
        starts.clear();
        failure = null;
        stepsUntilCrash = Integer.MAX_VALUE;
    }

    void setState(String sessionId, InstanceState state) {
        statesBySessionId.put(new SessionId(UUID.fromString(sessionId)), state);
    }

    /** The instance disappears without the hub being involved. */
    void loseInstance(String sessionId) {
        statesBySessionId.remove(new SessionId(UUID.fromString(sessionId)));
    }

    Optional<InstanceState> findState(String sessionId) {
        return Optional.ofNullable(statesBySessionId.get(new SessionId(UUID.fromString(sessionId))));
    }

    /** Every start of a session that had no complete instance yet. */
    List<InstanceSpec> findStarts(String sessionId) {
        return starts.stream()
                .filter(spec -> spec.sessionId().value().toString().equals(sessionId))
                .toList();
    }

    /** Every call fails from now on. */
    void failWith(RuntimeException newFailure) {
        failure = newFailure;
    }

    void work() {
        failure = null;
    }

    /** Each call has two steps: the moment before it takes effect and the moment after. */
    void crashHubAfter(int steps) {
        stepsUntilCrash = steps;
    }

    boolean hasCrashedHub() {
        return stepsUntilCrash <= 0;
    }

    private void takeStep() {
        if (stepsUntilCrash > 0 && --stepsUntilCrash == 0) throw new HubCrash();
    }

    private void beginCall() {
        if (failure != null) throw failure;
        takeStep();
    }

    @Override
    public void ensureStarted(InstanceSpec spec) {
        beginCall();
        var existingState = statesBySessionId.get(spec.sessionId());
        if (existingState == null || existingState == InstanceState.INCOMPLETE) {
            statesBySessionId.put(spec.sessionId(), InstanceState.STARTING);
            starts.add(spec);
        }
        takeStep();
    }

    @Override
    public void ensureStopped(SessionId sessionId) {
        beginCall();
        statesBySessionId.remove(sessionId);
        takeStep();
    }

    @Override
    public List<InstanceSnapshot> listInstances() {
        beginCall();
        var instances = statesBySessionId.entrySet().stream()
                .map(instance -> new InstanceSnapshot(instance.getKey(), instance.getValue()))
                .toList();
        takeStep();
        return instances;
    }
}
