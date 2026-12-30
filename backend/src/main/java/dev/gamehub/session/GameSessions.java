package dev.gamehub.session;

import dev.gamehub.registry.GameDirectory;
import dev.gamehub.registry.GameVersionSummary;
import dev.gamehub.session.lifecycle.GameSession;
import dev.gamehub.session.lifecycle.GameSessionRepository;
import dev.gamehub.session.lifecycle.Participant;
import dev.gamehub.session.lifecycle.SessionDescriber;
import dev.gamehub.session.lifecycle.SessionLifecycle;
import dev.gamehub.session.ticket.TicketService;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * What a lobby does with sessions. Whoever changes a session together with a lobby locks the session first, see the
 * methods below that say so. The locks last until the end of the transaction, so it has to begin before the call.
 */
@Component
public class GameSessions {

    private final GameSessionRepository sessionRepository;
    private final SessionLifecycle sessionLifecycle;
    private final TicketService ticketService;
    private final SessionDescriber sessionDescriber;
    private final GameDirectory gameDirectory;

    GameSessions(
            GameSessionRepository sessionRepository,
            SessionLifecycle sessionLifecycle,
            TicketService ticketService,
            SessionDescriber sessionDescriber,
            GameDirectory gameDirectory) {
        this.sessionRepository = sessionRepository;
        this.sessionLifecycle = sessionLifecycle;
        this.ticketService = ticketService;
        this.sessionDescriber = sessionDescriber;
        this.gameDirectory = gameDirectory;
    }

    /**
     * The caller has locked the lobby and knows that no other session is active in it.
     *
     * @param userIds everyone who takes part, including the host
     */
    @Transactional
    public StartedSession startSession(
            UUID lobbyId, GameVersionSummary version, UUID hostUserId, Collection<UUID> userIds) {
        return describeStart(sessionLifecycle.createSession(lobbyId, version, hostUserId, userIds));
    }

    @Transactional(readOnly = true)
    public Optional<StartedSession> findActiveSession(UUID lobbyId) {
        return sessionRepository.findActiveByLobbyId(lobbyId).map(GameSessions::describeStart);
    }

    private static StartedSession describeStart(GameSession session) {
        return new StartedSession(session.getId(), session.getStatus());
    }

    /** The active session of the lobby, or the one that ended last. */
    @Transactional(readOnly = true)
    public Optional<SessionDetails> findLastSession(UUID lobbyId) {
        return sessionRepository
                .findActiveByLobbyId(lobbyId)
                // Only then by time, because the clock of a server can be set back.
                .or(() -> sessionRepository.findFirstByLobbyIdOrderByCreatedAtDesc(lobbyId))
                .map(sessionDescriber::describeSession);
    }

    /** Everyone who may enter the active session of the lobby, by their user ID. Empty if there is none. */
    @Transactional(readOnly = true)
    public Map<UUID, Participation> findParticipations(UUID lobbyId) {
        return sessionRepository.findActiveByLobbyId(lobbyId).stream()
                .flatMap(session -> session.getParticipants().values().stream())
                // Without players who deleted their account.
                .filter(participant -> participant.getUserId() != null && !participant.isAccessRevoked())
                .collect(Collectors.toMap(
                        Participant::getUserId,
                        participant ->
                                participant.getJoinedAt() == null ? Participation.NOT_ENTERED : Participation.ENTERED));
    }

    /**
     * From now on, the user takes part in the active session of the lobby. Changes nothing if they already do. The caller
     * has locked the session and knows that the user is in the lobby.
     */
    @Transactional
    public void joinActiveSession(UUID lobbyId, UUID userId) {
        var session = sessionRepository
                .findActiveByLobbyIdForUpdate(lobbyId)
                .orElseThrow(SessionProblems::createSessionNotRunning);
        if (session.findPlayerId(userId).isPresent()) return;
        var version = gameDirectory.getVersion(session.getGameId(), session.getGameVersionId());
        if (!version.lateJoin()) throw SessionProblems.createLateJoinNotSupported();
        if (session.getParticipants().size() >= version.maxPlayers()) throw SessionProblems.createSessionFull();
        sessionLifecycle.addLateParticipant(session, userId);
    }

    /** Locks the session and returns the ID of its lobby. Refuses with {@code SESSION_NOT_FOUND}. */
    @Transactional
    public UUID lockSession(UUID sessionId) {
        return sessionRepository
                .findByIdForUpdate(sessionId)
                .map(GameSession::getLobbyId)
                .orElseThrow(SessionProblems::createSessionNotFound);
    }

    /** Locks the session that is active in the lobby, if there is one. */
    @Transactional
    public void lockActiveSession(UUID lobbyId) {
        sessionRepository.findActiveByLobbyIdForUpdate(lobbyId);
    }

    /** Changes nothing if the session has already ended. */
    @Transactional
    public void cancelSession(UUID sessionId, EndReason reason) {
        sessionLifecycle.abortSession(sessionId, reason);
    }

    /** Does nothing if no session is active in the lobby. The caller has locked the session. */
    @Transactional
    public void cancelActiveSession(UUID lobbyId, EndReason reason) {
        sessionRepository
                .findActiveByLobbyIdForUpdate(lobbyId)
                .ifPresent(session -> sessionLifecycle.abortSession(session.getId(), reason));
    }

    /**
     * From now on, the user cannot enter the active session of the lobby anymore, but stays in its result. Does nothing
     * if there is no such session or if they do not take part. The caller has locked the session.
     */
    @Transactional
    public void revokeAccess(UUID lobbyId, UUID userId) {
        sessionRepository
                .findActiveByLobbyIdForUpdate(lobbyId)
                .ifPresent(session -> session.findPlayerId(userId).ifPresent(playerId -> {
                    sessionLifecycle.revokeAccess(session.getId(), playerId);
                    ticketService.invalidateCodes(session.getId(), playerId);
                }));
    }
}
