package dev.gamehub.lobby.push;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Everybody only decides about their own browsers. */
@RestController
@RequestMapping("/api/v1/me/push-subscriptions")
class PushController {

    private final PushService pushService;
    private final PushKey pushKey;

    PushController(PushService pushService, PushKey pushKey) {
        this.pushService = pushService;
        this.pushKey = pushKey;
    }

    /** @param publicKey with which the browser recognizes messages of this hub */
    record PushSettings(String publicKey) {}

    /**
     * What the browser got from its push service.
     *
     * @param publicKey the key {@code p256dh}
     * @param authSecret the key {@code auth}
     */
    record NewPushSubscription(String endpoint, String publicKey, String authSecret) {}

    record PushSubscriptionRemoval(String endpoint) {}

    @GetMapping(path = "/settings", produces = MediaType.APPLICATION_JSON_VALUE)
    PushSettings getSettings() {
        return new PushSettings(pushKey.getPublicKey());
    }

    @PutMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void subscribe(Authentication authentication, @RequestBody NewPushSubscription subscription) {
        pushService.subscribe(
                authentication.getName(), subscription.endpoint(), subscription.publicKey(), subscription.authSecret());
    }

    /** Not a DELETE with the address in the path, because that would end up in the logs of Traefik. */
    @PostMapping("/removal")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void unsubscribe(Authentication authentication, @RequestBody PushSubscriptionRemoval removal) {
        pushService.unsubscribe(authentication.getName(), removal.endpoint());
    }
}
