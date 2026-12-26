package dev.gamehub.session.ticket;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.session.SessionEnded;
import dev.gamehub.session.SessionProblems;
import dev.gamehub.session.SessionStatus;
import dev.gamehub.session.lifecycle.GameSessionRepository;
import dev.gamehub.session.lifecycle.SessionLifecycle;
import dev.gamehub.session.lifecycle.SessionProperties;
import dev.gamehub.user.UserDirectory;
import java.time.Clock;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Issues one-time codes and redeems them, see ADR 003. Everything here locks the session first, so that a code never
 * outlives the right to use it.
 */
@Service
public class TicketService {

    private final JoinTicketRepository ticketRepository;
    private final GameSessionRepository sessionRepository;
    private final SessionLifecycle sessionLifecycle;
    private final SessionProperties properties;
    private final UserDirectory userDirectory;
    private final Clock clock;

    TicketService(
            JoinTicketRepository ticketRepository,
            GameSessionRepository sessionRepository,
            SessionLifecycle sessionLifecycle,
            SessionProperties properties,
            UserDirectory userDirectory,
            Clock clock) {
        this.ticketRepository = ticketRepository;
        this.sessionRepository = sessionRepository;
        this.sessionLifecycle = sessionLifecycle;
        this.properties = properties;
        this.userDirectory = userDirectory;
        this.clock = clock;
    }

    /**
     * Returns the address that leads the player into the game. The code is in the part after {@code #}, which browsers
     * do not send to servers, so it does not end up in their logs.
     */
    @Transactional
    String createEntryAddress(String keycloakSubject, UUID sessionId) {
        var userId = userDirectory.getUserId(keycloakSubject);
        var session =
                sessionRepository.findByIdForUpdate(sessionId).orElseThrow(SessionProblems::createSessionNotFound);
        var playerId = session.findPlayerId(userId).orElseThrow(SessionProblems::createSessionNotFound);
        if (session.getParticipants().get(playerId).isAccessRevoked()) {
            throw new ProblemException(
                    HttpStatus.FORBIDDEN, "REMOVED_FROM_LOBBY", "The host removed you from this lobby");
        }
        if (session.getStatus() != SessionStatus.RUNNING) {
            throw new ProblemException(HttpStatus.CONFLICT, "SESSION_NOT_RUNNING", "This game is not running");
        }
        // Only the latest code of a player works, for example if they opened the game twice.
        ticketRepository.deleteByPlayer(sessionId, playerId);
        var oneTimeCode = OneTimeCode.generate();
        var expiresAt = clock.instant().plus(properties.oneTimeCodeLifetime());
        ticketRepository.save(new JoinTicket(oneTimeCode, sessionId, playerId, expiresAt));
        return properties.createInstanceAddress(sessionId) + "/#gamehub_ticket=" + oneTimeCode.value();
    }

    /**
     * Returns the player ID. Returns nothing if the code is not valid, without a reason, because nobody should learn
     * anything about codes that are not meant for them.
     */
    @Transactional
    public Optional<String> redeemCode(UUID sessionId, OneTimeCode oneTimeCode) {
        sessionRepository.findByIdForUpdate(sessionId).orElseThrow();
        var tokenHash = oneTimeCode.calculateHash();
        if (ticketRepository.markUsed(tokenHash, sessionId, clock.instant()) == 0) return Optional.empty();
        var playerId = ticketRepository.findByTokenHash(tokenHash).orElseThrow().getPlayerId();
        sessionLifecycle.recordEntry(sessionId, playerId);
        return Optional.of(playerId);
    }

    /** For a participant who may no longer enter. The caller has locked the session. */
    @Transactional
    public void invalidateCodes(UUID sessionId, String playerId) {
        ticketRepository.deleteByPlayer(sessionId, playerId);
    }

    /** In all sessions of the user. The caller has locked them. */
    @Transactional
    public void invalidateCodes(UUID userId) {
        ticketRepository.deleteByUser(userId);
    }

    /** Nobody can enter anymore, so nothing has to be kept. */
    @EventListener
    void deleteCodes(SessionEnded event) {
        ticketRepository.deleteBySession(event.sessionId());
    }
}
