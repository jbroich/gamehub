package dev.gamehub.lobby.call;

import dev.gamehub.lobby.call.GameCallService.CallablePlayer;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
class GameCallController {

    private final GameCallService gameCallService;

    GameCallController(GameCallService gameCallService) {
        this.gameCallService = gameCallService;
    }

    /** @param visible whether members of a lobby see that this player is online */
    record OnlineVisibility(boolean visible) {}

    @GetMapping(path = "/lobbies/{lobbyId}/callable-players", produces = MediaType.APPLICATION_JSON_VALUE)
    List<CallablePlayer> findCallablePlayers(Authentication authentication, @PathVariable UUID lobbyId) {
        return gameCallService.findCallablePlayers(authentication.getName(), lobbyId);
    }

    @PutMapping("/lobbies/{lobbyId}/calls/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void callPlayer(Authentication authentication, @PathVariable UUID lobbyId, @PathVariable UUID userId) {
        gameCallService.callPlayer(authentication.getName(), lobbyId, userId);
    }

    /** The same as {@code /ws/me} sends. */
    @GetMapping(path = "/me/calls", produces = MediaType.APPLICATION_JSON_VALUE)
    PlayerNews getNews(Authentication authentication) {
        return gameCallService.getNews(authentication.getName());
    }

    @DeleteMapping("/me/calls/{lobbyId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void declineCall(Authentication authentication, @PathVariable UUID lobbyId) {
        gameCallService.declineCall(authentication.getName(), lobbyId);
    }

    @GetMapping(path = "/me/online-visibility", produces = MediaType.APPLICATION_JSON_VALUE)
    OnlineVisibility getVisibility(Authentication authentication) {
        return new OnlineVisibility(gameCallService.isVisible(authentication.getName()));
    }

    @PutMapping("/me/online-visibility")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeVisibility(Authentication authentication, @RequestBody OnlineVisibility visibility) {
        gameCallService.changeVisibility(authentication.getName(), visibility.visible());
    }
}
