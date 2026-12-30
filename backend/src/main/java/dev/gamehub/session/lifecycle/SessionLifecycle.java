package dev.gamehub.session.lifecycle;

import dev.gamehub.registry.GameVersionSummary;
import dev.gamehub.session.EndReason;
import dev.gamehub.session.RoundCompleted;
import dev.gamehub.session.SessionEnded;
import dev.gamehub.session.SessionReady;
import dev.gamehub.session.SessionStatus;
import dev.gamehub.user.UserDirectory;
import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.BiConsumer;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Creates sessions and moves them from one state to the next. Whoever comes too late, because the session has ended
 * in the meantime, changes nothing. That makes every step safe to repeat.
 */
@Component
public class SessionLifecycle {

    private final GameSessionRepository sessionRepository;
    private final GameRoundRepository roundRepository;
    private final UserDirectory userDirectory;
    private final SessionProperties properties;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;

    SessionLifecycle(
            GameSessionRepository sessionRepository,
            GameRoundRepository roundRepository,
            UserDirectory userDirectory,
            SessionProperties properties,
            ApplicationEventPublisher eventPublisher,
            Clock clock) {
        this.sessionRepository = sessionRepository;
        this.roundRepository = roundRepository;
        this.userDirectory = userDirectory;
        this.properties = properties;
        this.eventPublisher = eventPublisher;
        this.clock = clock;
    }

    @Transactional
    public GameSession createSession(
            UUID lobbyId, GameVersionSummary version, UUID hostUserId, Collection<UUID> userIds) {
        var now = clock.instant();
        // Fixed from the start, because games learn it before they are ready. That is why it includes the start.
        var deadline = now.plus(properties.startLimit()).plus(version.maxDuration());
        var displayNamesByUserId = userDirectory.findDisplayNames(userIds);
        // Last, because sessions of the same game wait for each other from here on.
        var addressName = chooseAddressName(version);
        return sessionRepository.save(new GameSession(
                lobbyId, version.gameId(), version.id(), addressName, hostUserId, displayNamesByUserId, now, deadline));
    }

    /**
     * The lowest free one, so that players come back to addresses their browser knows, see ADR 038. No ID of a game
     * contains two hyphens in a row, so a number never leads to the address of another game.
     */
    private String chooseAddressName(GameVersionSummary version) {
        sessionRepository.lockAddresses(version.gameId());
        var takenAddressNames = sessionRepository.findTakenAddressNames(version.gameId());
        var addressName = version.slug();
        for (var number = 2; takenAddressNames.contains(addressName); number++) {
            addressName = version.slug() + "--" + number;
        }
        return addressName;
    }

    /** The instance is ready, players can enter. */
    @Transactional
    public void markRunning(UUID sessionId) {
        var session = getSessionForUpdate(sessionId);
        if (session.getStatus() != SessionStatus.STARTING) return;
        session.markRunning(clock.instant());
        eventPublisher.publishEvent(new SessionReady(sessionId, session.getLobbyId()));
    }

    /** The instance never got ready. */
    @Transactional
    public void failSession(UUID sessionId, EndReason reason) {
        endSession(sessionId, (session, now) -> session.fail(reason, now));
    }

    /** Cancelled, or something went wrong while the game was running. */
    @Transactional
    public void abortSession(UUID sessionId, EndReason reason) {
        endSession(sessionId, (session, now) -> session.abort(reason, now));
    }

    @Transactional
    public void abortSessionByGame(UUID sessionId, String reasonForPlayers) {
        endSession(sessionId, (session, now) -> session.abortByGame(reasonForPlayers, now));
    }

    @Transactional
    public void completeSession(UUID sessionId, Map<String, PlayerResult> resultsByPlayerId) {
        endSession(sessionId, (session, now) -> session.complete(resultsByPlayerId, now));
    }

    @Transactional
    public void completeWithoutResult(UUID sessionId) {
        endSession(sessionId, GameSession::completeWithoutResult);
    }

    /** The caller has locked the session and knows that it is running and that there is no such round yet. */
    @Transactional
    public void recordRound(GameSession session, int number, Map<String, PlayerResult> resultsByPlayerId) {
        roundRepository.save(new GameRound(session.getId(), number, resultsByPlayerId, clock.instant()));
        eventPublisher.publishEvent(new RoundCompleted(session.getId(), session.getLobbyId()));
    }

    private void endSession(UUID sessionId, BiConsumer<GameSession, Instant> transition) {
        var session = getSessionForUpdate(sessionId);
        if (session.isEnded()) return;
        transition.accept(session, clock.instant());
        eventPublisher.publishEvent(new SessionEnded(sessionId, session.getLobbyId()));
    }

    /** Returns whether the session is still active. */
    @Transactional
    public boolean recordHeartbeat(UUID sessionId) {
        var session = getSessionForUpdate(sessionId);
        if (session.isEnded()) return false;
        session.recordHeartbeat(clock.instant());
        return true;
    }

    /** The caller has locked the session and knows that it is active and that there is a free place. */
    @Transactional
    public void addLateParticipant(GameSession session, UUID userId) {
        session.addLateParticipant(
                userId, userDirectory.findDisplayNames(List.of(userId)).get(userId));
    }

    /** The participant stays in the result, but can no longer enter the game. */
    @Transactional
    public void revokeAccess(UUID sessionId, String playerId) {
        getSessionForUpdate(sessionId).revokeAccess(playerId);
    }

    /** Remembers when a participant entered the game for the first time. */
    @Transactional
    public void recordEntry(UUID sessionId, String playerId) {
        getSessionForUpdate(sessionId).recordEntry(playerId, clock.instant());
    }

    private GameSession getSessionForUpdate(UUID sessionId) {
        return sessionRepository.findByIdForUpdate(sessionId).orElseThrow();
    }
}
