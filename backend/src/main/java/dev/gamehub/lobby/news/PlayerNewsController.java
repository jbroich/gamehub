package dev.gamehub.lobby.news;

import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class PlayerNewsController {

    private final PlayerNewsService playerNewsService;

    PlayerNewsController(PlayerNewsService playerNewsService) {
        this.playerNewsService = playerNewsService;
    }

    /** The same as {@code /ws/me} sends. */
    @GetMapping(path = "/api/v1/me/news", produces = MediaType.APPLICATION_JSON_VALUE)
    PlayerNews getNews(Authentication authentication) {
        return playerNewsService.describeOwnNews(authentication.getName());
    }
}
