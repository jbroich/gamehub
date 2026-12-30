package dev.gamehub.session.gameapi;

import dev.gamehub.registry.GameDirectory;
import dev.gamehub.session.SessionStatus;
import dev.gamehub.session.lifecycle.GameResult;
import dev.gamehub.session.lifecycle.GameRoundRepository;
import dev.gamehub.session.lifecycle.GameSession;
import dev.gamehub.session.lifecycle.GameSessionRepository;
import dev.gamehub.session.lifecycle.Participant;
import dev.gamehub.session.lifecycle.PlayerResult;
import dev.gamehub.session.lifecycle.SessionLifecycle;
import dev.gamehub.session.ticket.OneTimeCode;
import dev.gamehub.session.ticket.TicketService;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** What instances can do, always for the session that their token belongs to. See GAME_CONTRACT.md. */
@Service
class GameApiService {

    /** Games need a name for everyone, also if a player deletes their account while the session is running. */
    private static final String NAME_OF_DELETED_PLAYERS = "Deleted player";

    private final GameSessionRepository sessionRepository;
    private final GameRoundRepository roundRepository;
    private final SessionLifecycle sessionLifecycle;
    private final TicketService ticketService;
    private final GameDirectory gameDirectory;

    GameApiService(
            GameSessionRepository sessionRepository,
            GameRoundRepository roundRepository,
            SessionLifecycle sessionLifecycle,
            TicketService ticketService,
            GameDirectory gameDirectory) {
        this.sessionRepository = sessionRepository;
        this.roundRepository = roundRepository;
        this.sessionLifecycle = sessionLifecycle;
        this.ticketService = ticketService;
        this.gameDirectory = gameDirectory;
    }

    /**
     * @param gameId the ID in the manifest
     * @param endsAt when the hub ends the session at the latest
     */
    record SessionDescription(
            UUID sessionId, String gameId, String gameVersion, Instant endsAt, List<Player> players) {}

    /** @param host whether this player started the session */
    record Player(String playerId, String displayName, boolean host) {}

    @Transactional(readOnly = true)
    SessionDescription describeSession(UUID sessionId) {
        var session = sessionRepository.findById(sessionId).orElseThrow();
        var version = gameDirectory.getVersion(session.getGameId(), session.getGameVersionId());
        return new SessionDescription(
                sessionId,
                version.slug(),
                version.version(),
                session.getDeadlineAt(),
                session.getParticipants().entrySet().stream()
                        .filter(participant -> participant.getValue().isKnownToGame())
                        // Always in the same order.
                        .sorted(Map.Entry.comparingByKey())
                        .map(participant -> describePlayer(participant.getKey(), participant.getValue()))
                        .toList());
    }

    private static Player describePlayer(String playerId, Participant participant) {
        var displayName = participant.getDisplayName();
        return new Player(playerId, displayName == null ? NAME_OF_DELETED_PLAYERS : displayName, participant.isHost());
    }

    @Transactional
    Player redeemCode(UUID sessionId, OneTimeCode oneTimeCode) {
        var session = lockSession(sessionId);
        if (session.isEnded()) throw GameApiProblems.createSessionEnded();
        var playerId =
                ticketService.redeemCode(sessionId, oneTimeCode).orElseThrow(GameApiProblems::createTicketInvalid);
        return describePlayer(playerId, session.getParticipants().get(playerId));
    }

    /** Stores a round and lets the session go on. Safe to repeat, also after the session has ended. */
    @Transactional
    void submitRound(UUID sessionId, int number, Map<String, PlayerResult> resultsByPlayerId) {
        var session = lockSession(sessionId);
        var storedRound = roundRepository.findBySessionIdAndNumber(sessionId, number);
        if (storedRound.isPresent()) {
            if (storedRound.get().getResults().equals(resultsByPlayerId)) return;
            throw GameApiProblems.createResultConflict();
        }
        if (session.isEnded()) throw GameApiProblems.createSessionEnded();
        requireOnlyParticipants(session, resultsByPlayerId);
        if (session.getStatus() != SessionStatus.RUNNING) throw GameApiProblems.createSessionNotRunning();
        sessionLifecycle.recordRound(session, number, resultsByPlayerId);
    }

    /**
     * Ends the session. The same result again changes nothing, so that a game can repeat it if the answer got lost.
     */
    @Transactional
    void submitResult(UUID sessionId, GameResult result) {
        var session = lockSession(sessionId);
        if (session.isEnded()) {
            confirmStoredResult(session, result);
            return;
        }
        switch (result) {
            case GameResult.Completed completed -> {
                requireAllParticipants(session, completed);
                if (session.getStatus() != SessionStatus.RUNNING) throw GameApiProblems.createSessionNotRunning();
                sessionLifecycle.completeSession(sessionId, completed.resultsByPlayerId());
            }
            case GameResult.Ended ended -> {
                if (session.getStatus() != SessionStatus.RUNNING) throw GameApiProblems.createSessionNotRunning();
                sessionLifecycle.completeWithoutResult(sessionId);
            }
            case GameResult.Aborted aborted -> sessionLifecycle.abortSessionByGame(sessionId, aborted.reason());
        }
    }

    private static void confirmStoredResult(GameSession session, GameResult result) {
        var storedResult = session.findResult().orElseThrow(GameApiProblems::createSessionEnded);
        if (!storedResult.equals(result)) throw GameApiProblems.createResultConflict();
    }

    private static void requireOnlyParticipants(GameSession session, Map<String, PlayerResult> resultsByPlayerId) {
        var unknownIds = new TreeSet<>(resultsByPlayerId.keySet());
        unknownIds.removeAll(session.getParticipants().keySet());
        if (!unknownIds.isEmpty()) {
            throw GameApiProblems.createResultInvalid("Player " + unknownIds.first() + " does not take part.");
        }
    }

    private static void requireAllParticipants(GameSession session, GameResult.Completed result) {
        requireOnlyParticipants(session, result.resultsByPlayerId());
        var missingIds = new TreeSet<>(session.findPlayerIdsThatNeedResult());
        missingIds.removeAll(result.resultsByPlayerId().keySet());
        if (!missingIds.isEmpty()) {
            throw GameApiProblems.createResultInvalid("Player " + missingIds.first() + " is missing.");
        }
    }

    private GameSession lockSession(UUID sessionId) {
        return sessionRepository.findByIdForUpdate(sessionId).orElseThrow();
    }
}
