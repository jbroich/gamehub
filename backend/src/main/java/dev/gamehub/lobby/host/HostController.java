package dev.gamehub.lobby.host;

import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/lobbies/{lobbyId}")
class HostController {

    private final HostService hostService;

    HostController(HostService hostService) {
        this.hostService = hostService;
    }

    /** @param userId the member who takes over */
    record HostChange(UUID userId) {}

    record GameChoice(String gameSlug) {}

    @DeleteMapping("/members/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void removeMember(Authentication authentication, @PathVariable UUID lobbyId, @PathVariable UUID userId) {
        hostService.removeMember(authentication.getName(), lobbyId, userId);
    }

    @PutMapping("/host")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void handOverHost(Authentication authentication, @PathVariable UUID lobbyId, @RequestBody HostChange hostChange) {
        hostService.handOverHost(authentication.getName(), lobbyId, hostChange.userId());
    }

    @PutMapping("/game")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeGame(Authentication authentication, @PathVariable UUID lobbyId, @RequestBody GameChoice gameChoice) {
        hostService.changeGame(authentication.getName(), lobbyId, gameChoice.gameSlug());
    }
}
