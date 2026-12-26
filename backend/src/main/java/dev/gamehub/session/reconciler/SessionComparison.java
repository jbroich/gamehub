package dev.gamehub.session.reconciler;

import dev.gamehub.orchestrator.InstanceSnapshot;
import dev.gamehub.orchestrator.InstanceState;
import dev.gamehub.session.EndReason;
import dev.gamehub.session.lifecycle.GameSession;
import dev.gamehub.session.lifecycle.GameSessionRepository;
import dev.gamehub.session.lifecycle.SessionLifecycle;
import dev.gamehub.session.lifecycle.SessionProperties;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Decides what the state of an instance means for its session, see the table in ARCHITECTURE.md 5.2. Changes only the
 * database. What has to happen to the instance is returned, because no transaction may wait for the orchestrator.
 */
@Service
class SessionComparison {

    enum InstanceTask {
        NONE,
        START,
        STOP
    }

    private final GameSessionRepository sessionRepository;
    private final SessionLifecycle sessionLifecycle;
    private final SessionProperties sessionProperties;
    private final ReconcilerProperties properties;
    private final Clock clock;

    SessionComparison(
            GameSessionRepository sessionRepository,
            SessionLifecycle sessionLifecycle,
            SessionProperties sessionProperties,
            ReconcilerProperties properties,
            Clock clock) {
        this.sessionRepository = sessionRepository;
        this.sessionLifecycle = sessionLifecycle;
        this.sessionProperties = sessionProperties;
        this.properties = properties;
        this.clock = clock;
    }

    /** All active sessions, and those that have ended but may still have an instance. */
    @Transactional(readOnly = true)
    List<UUID> findSessionIds() {
        return sessionRepository.findIdsWithResources();
    }

    /**
     * @param instance empty if there is none
     * @param hubStartedAt before that, neither games nor players could reach the hub
     */
    @Transactional
    InstanceTask compare(UUID sessionId, Optional<InstanceSnapshot> instance, Instant hubStartedAt) {
        // Locked, because a heartbeat or a result may arrive right now.
        var session = sessionRepository.findByIdForUpdate(sessionId).orElseThrow();
        return switch (session.getStatus()) {
            case STARTING -> continueStart(session, instance);
            case RUNNING -> {
                findReasonToAbort(session, instance, hubStartedAt)
                        .ifPresent(reason -> sessionLifecycle.abortSession(sessionId, reason));
                yield InstanceTask.NONE;
            }
            case COMPLETED, FAILED, ABORTED -> releaseResources(session, instance);
        };
    }

    /** For the time in which nobody knows how the instances are doing. The limits apply anyway. */
    @Transactional
    void applyTimeLimits(UUID sessionId, Instant hubStartedAt) {
        var session = sessionRepository.findByIdForUpdate(sessionId).orElseThrow();
        switch (session.getStatus()) {
            case STARTING -> {
                if (isStartOverdue(session)) sessionLifecycle.failSession(sessionId, EndReason.START_TIMEOUT);
            }
            case RUNNING ->
                findExceededLimit(session, hubStartedAt)
                        .ifPresent(reason -> sessionLifecycle.abortSession(sessionId, reason));
            case COMPLETED, FAILED, ABORTED -> {}
        }
    }

    private InstanceTask continueStart(GameSession session, Optional<InstanceSnapshot> instance) {
        var state = instance.map(InstanceSnapshot::state).orElse(InstanceState.INCOMPLETE);
        switch (state) {
            // Also if it took too long, because the hub may have been down in the meantime.
            case READY -> sessionLifecycle.markRunning(session.getId());
            case ENDED -> sessionLifecycle.failSession(session.getId(), EndReason.INSTANCE_CRASHED);
            case IMAGE_UNAVAILABLE -> sessionLifecycle.failSession(session.getId(), EndReason.IMAGE_UNAVAILABLE);
            case INCOMPLETE, STARTING -> {
                if (isStartOverdue(session)) {
                    sessionLifecycle.failSession(session.getId(), EndReason.START_TIMEOUT);
                } else if (state == InstanceState.INCOMPLETE) {
                    return InstanceTask.START;
                }
            }
        }
        return InstanceTask.NONE;
    }

    private boolean isStartOverdue(GameSession session) {
        return isOver(session.getCreatedAt(), sessionProperties.startLimit());
    }

    /** Never starts a missing instance again, because the state of the game was only in its memory (ADR 005). */
    private Optional<EndReason> findReasonToAbort(
            GameSession session, Optional<InstanceSnapshot> instance, Instant hubStartedAt) {
        var isDamaged = instance.map(InstanceSnapshot::state)
                // An incomplete one was complete before, because players could enter it.
                .map(state -> state == InstanceState.ENDED || state == InstanceState.INCOMPLETE)
                .orElse(true);
        return isDamaged ? Optional.of(EndReason.INSTANCE_CRASHED) : findExceededLimit(session, hubStartedAt);
    }

    private Optional<EndReason> findExceededLimit(GameSession session, Instant hubStartedAt) {
        var lastSignOfLife = findLatest(session.getStartedAt(), session.getLastHeartbeatAt(), hubStartedAt);
        if (isOver(lastSignOfLife, properties.heartbeatLimit())) return Optional.of(EndReason.HEARTBEAT_LOST);

        // After a restart, games get the chance to deliver the result they could not send in the meantime.
        var isRestartRecent = !isOver(hubStartedAt, properties.heartbeatLimit());
        if (isOver(session.getDeadlineAt(), Duration.ZERO) && !isRestartRecent) {
            return Optional.of(EndReason.MAX_DURATION_REACHED);
        }
        var playersCanJoinSince = findLatest(session.getStartedAt(), hubStartedAt);
        if (!session.wasEntered() && isOver(playersCanJoinSince, properties.joinLimit())) {
            return Optional.of(EndReason.NOBODY_JOINED);
        }
        return Optional.empty();
    }

    private InstanceTask releaseResources(GameSession session, Optional<InstanceSnapshot> instance) {
        // Nobody was in a game that never ran, so nobody looks at its final screen.
        var gracePeriod = session.getStartedAt() == null ? Duration.ZERO : properties.resultGracePeriod();
        if (!isOver(session.getEndedAt(), gracePeriod)) return InstanceTask.NONE;
        if (instance.isPresent()) return InstanceTask.STOP;
        // Only now that it is really gone. Stopping may take a while or fail.
        session.markResourcesReleased(clock.instant());
        return InstanceTask.NONE;
    }

    private boolean isOver(Instant start, Duration limit) {
        return !clock.instant().isBefore(start.plus(limit));
    }

    private static Instant findLatest(Instant... instants) {
        return Stream.of(instants)
                .filter(instant -> instant != null)
                .max(Instant::compareTo)
                .orElseThrow();
    }
}
