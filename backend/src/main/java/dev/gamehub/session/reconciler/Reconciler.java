package dev.gamehub.session.reconciler;

import dev.gamehub.orchestrator.GameInstanceOrchestrator;
import dev.gamehub.orchestrator.InstanceSnapshot;
import dev.gamehub.orchestrator.InstanceStartException;
import dev.gamehub.orchestrator.SessionId;
import dev.gamehub.session.EndReason;
import dev.gamehub.session.lifecycle.SessionLifecycle;
import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Brings the instances in line with the sessions in the database, again and again (ADR 004). It remembers nothing
 * about them between two runs. So it does not matter where an earlier one was interrupted, for example because the hub
 * crashed.
 */
@Component
@EnableConfigurationProperties(ReconcilerProperties.class)
class Reconciler {

    private static final Logger log = LoggerFactory.getLogger(Reconciler.class);

    private final Optional<GameInstanceOrchestrator> configuredOrchestrator;
    private final SessionComparison sessionComparison;
    private final InstanceSpecFactory instanceSpecFactory;
    private final SessionLifecycle sessionLifecycle;
    private final Clock clock;

    /** When the first run began. The web server starts just before it, so games cannot have reached the hub earlier. */
    private Instant hubStartedAt;

    /** @param configuredOrchestrator empty as long as there is no adapter for the environment of the hub */
    Reconciler(
            Optional<GameInstanceOrchestrator> configuredOrchestrator,
            SessionComparison sessionComparison,
            InstanceSpecFactory instanceSpecFactory,
            SessionLifecycle sessionLifecycle,
            Clock clock) {
        this.configuredOrchestrator = configuredOrchestrator;
        this.sessionComparison = sessionComparison;
        this.instanceSpecFactory = instanceSpecFactory;
        this.sessionLifecycle = sessionLifecycle;
        this.clock = clock;
        if (configuredOrchestrator.isEmpty()) log.warn("Nothing can start games, so they stay in STARTING");
    }

    @Scheduled(fixedDelayString = "${gamehub.reconciler.interval}")
    void reconcile() {
        if (hubStartedAt == null) hubStartedAt = clock.instant();
        configuredOrchestrator.ifPresent(this::reconcileInstances);
    }

    private void reconcileInstances(GameInstanceOrchestrator orchestrator) {
        Map<UUID, InstanceSnapshot> instancesBySessionId;
        try {
            // Before reading the sessions. Otherwise, a new instance could look like one without a session.
            instancesBySessionId = orchestrator.listInstances().stream()
                    .collect(Collectors.toMap(instance -> instance.sessionId().value(), Function.identity()));
        } catch (RuntimeException exception) {
            // Says nothing about the instances, so no session may end because of a missing one.
            log.error("Could not list the instances", exception);
            for (var sessionId : sessionComparison.findSessionIds()) {
                continueWithNextOnFailure(sessionId, () -> sessionComparison.applyTimeLimits(sessionId, hubStartedAt));
            }
            return;
        }
        var sessionIds = sessionComparison.findSessionIds();
        for (var sessionId : sessionIds) {
            var instance = Optional.ofNullable(instancesBySessionId.get(sessionId));
            continueWithNextOnFailure(sessionId, () -> reconcileSession(orchestrator, sessionId, instance));
        }

        var unknownSessionIds = new HashSet<>(instancesBySessionId.keySet());
        sessionIds.forEach(unknownSessionIds::remove);
        for (var sessionId : unknownSessionIds) {
            log.warn("Removing an instance that belongs to no session: {}", sessionId);
            continueWithNextOnFailure(sessionId, () -> orchestrator.ensureStopped(new SessionId(sessionId)));
        }
    }

    /** One broken session must not keep the others waiting. The next run tries again. */
    private static void continueWithNextOnFailure(UUID sessionId, Runnable work) {
        try {
            work.run();
        } catch (RuntimeException exception) {
            log.error("Could not bring session {} in line with its instance", sessionId, exception);
        }
    }

    private void reconcileSession(
            GameInstanceOrchestrator orchestrator, UUID sessionId, Optional<InstanceSnapshot> instance) {
        switch (sessionComparison.compare(sessionId, instance, hubStartedAt)) {
            case START -> startInstance(orchestrator, sessionId);
            case STOP -> orchestrator.ensureStopped(new SessionId(sessionId));
            case NONE -> {}
        }
    }

    private void startInstance(GameInstanceOrchestrator orchestrator, UUID sessionId) {
        try {
            orchestrator.ensureStarted(instanceSpecFactory.createSpec(sessionId));
        } catch (InstanceStartException exception) {
            log.warn("Could not start the instance of session {}: {}", sessionId, exception.getMessage());
            sessionLifecycle.failSession(
                    sessionId,
                    switch (exception.getReason()) {
                        case CAPACITY_EXHAUSTED -> EndReason.CAPACITY_EXHAUSTED;
                        case IMAGE_UNAVAILABLE -> EndReason.IMAGE_UNAVAILABLE;
                    });
        }
    }
}
