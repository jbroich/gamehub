package dev.gamehub.lobby.play;

import dev.gamehub.session.StartedSession;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Cancelling a session belongs to the lobby as well, because only the lobby knows who its host is right now. */
@RestController
@RequestMapping("/api/v1")
class PlayController {

    private final PlayService playService;

    PlayController(PlayService playService) {
        this.playService = playService;
    }

    /** The game is not ready yet, so the answer is {@code 202}. The lobby shows when players can enter. */
    @PostMapping(path = "/lobbies/{lobbyId}/start", produces = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    StartedSession startGame(Authentication authentication, @PathVariable UUID lobbyId) {
        return playService.startGame(authentication.getName(), lobbyId);
    }

    /** Only while a game is starting or running that lets players join late. */
    @PostMapping("/lobbies/{lobbyId}/join-game")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void joinGame(Authentication authentication, @PathVariable UUID lobbyId) {
        playService.joinGame(authentication.getName(), lobbyId);
    }

    @PostMapping("/sessions/{sessionId}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void cancelSession(Authentication authentication, @PathVariable UUID sessionId) {
        var isAdmin = authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
        playService.cancelSession(authentication.getName(), isAdmin, sessionId);
    }
}
