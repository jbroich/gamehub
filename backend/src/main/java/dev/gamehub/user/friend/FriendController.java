package dev.gamehub.user.friend;

import dev.gamehub.user.friend.FriendService.FoundPlayer;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The module {@code lobby} tells who the friends are, because it knows who is online. */
@RestController
@RequestMapping("/api/v1")
class FriendController {

    private final FriendService friendService;

    FriendController(FriendService friendService) {
        this.friendService = friendService;
    }

    /** @param displayName all of it, so that nobody can list all players */
    @GetMapping(path = "/players", produces = MediaType.APPLICATION_JSON_VALUE)
    List<FoundPlayer> findPlayers(Authentication authentication, @RequestParam String displayName) {
        return friendService.findPlayers(authentication.getName(), displayName);
    }

    @PutMapping("/me/friends/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void addFriend(Authentication authentication, @PathVariable UUID userId) {
        friendService.addFriend(authentication.getName(), userId);
    }

    @DeleteMapping("/me/friends/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void removeFriend(Authentication authentication, @PathVariable UUID userId) {
        friendService.removeFriend(authentication.getName(), userId);
    }
}
