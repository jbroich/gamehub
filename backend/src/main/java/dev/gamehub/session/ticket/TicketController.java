package dev.gamehub.session.ticket;

import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sessions/{sessionId}")
class TicketController {

    private final TicketService ticketService;

    TicketController(TicketService ticketService) {
        this.ticketService = ticketService;
    }

    /** @param address leads into the game, works once and only for a short time */
    record GameEntry(String address) {

        /** Records print all their values, and the one-time code in the address must not end up in a log. */
        @Override
        public String toString() {
            return "GameEntry[hidden]";
        }
    }

    @PostMapping(path = "/ticket", produces = MediaType.APPLICATION_JSON_VALUE)
    GameEntry createGameEntry(Authentication authentication, @PathVariable UUID sessionId) {
        return new GameEntry(ticketService.createEntryAddress(authentication.getName(), sessionId));
    }
}
