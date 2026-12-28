package dev.gamehub.lobby.browse;

import dev.gamehub.lobby.browse.PublicLobbyService.PublicLobby;
import java.util.List;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Only for players who are logged in, so that no names get onto the internet. */
@RestController
@RequestMapping("/api/v1/lobbies")
class PublicLobbyController {

    private final PublicLobbyService publicLobbyService;

    PublicLobbyController(PublicLobbyService publicLobbyService) {
        this.publicLobbyService = publicLobbyService;
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    List<PublicLobby> findPublicLobbies(Authentication authentication) {
        return publicLobbyService.findPublicLobbies(authentication.getName());
    }
}
