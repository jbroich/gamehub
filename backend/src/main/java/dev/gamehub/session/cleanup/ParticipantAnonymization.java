package dev.gamehub.session.cleanup;

import dev.gamehub.session.lifecycle.GameSessionRepository;
import dev.gamehub.session.ticket.TicketService;
import dev.gamehub.user.AccountDeleted;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Forgets who took part when a player deletes their account. Their placement and score stay, because they belong to
 * the results of the others as well. The module {@code user} publishes the event within the transaction that deletes
 * the profile.
 */
@Component
class ParticipantAnonymization {

    private final GameSessionRepository sessionRepository;
    private final TicketService ticketService;

    ParticipantAnonymization(GameSessionRepository sessionRepository, TicketService ticketService) {
        this.sessionRepository = sessionRepository;
        this.ticketService = ticketService;
    }

    /**
     * After the lobby locked the player (1), so that no further session starts with them, and before it locks the lobby
     * (3). {@code LobbyLocks} explains the order.
     */
    @EventListener
    @Order(2)
    void removeReferences(AccountDeleted event) {
        var userId = event.userId();
        // A result that arrives right now would otherwise write the reference back.
        sessionRepository.lockByParticipant(userId);
        ticketService.invalidateCodes(userId);
        sessionRepository.anonymizeParticipant(userId);
    }
}
