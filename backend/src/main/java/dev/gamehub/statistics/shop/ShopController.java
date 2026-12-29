package dev.gamehub.statistics.shop;

import dev.gamehub.statistics.shop.ShopService.Shop;
import dev.gamehub.user.UserDirectory;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Everybody only shops for themselves. */
@RestController
@RequestMapping("/api/v1")
class ShopController {

    private final ShopService shopService;
    private final LookDirectory lookDirectory;
    private final UserDirectory userDirectory;

    ShopController(ShopService shopService, LookDirectory lookDirectory, UserDirectory userDirectory) {
        this.shopService = shopService;
        this.lookDirectory = lookDirectory;
        this.userDirectory = userDirectory;
    }

    record PlayerLook(UUID userId, Look look) {}

    @GetMapping(path = "/me/shop", produces = MediaType.APPLICATION_JSON_VALUE)
    Shop getShop(Authentication authentication) {
        return shopService.getShop(authentication.getName());
    }

    @PutMapping("/me/shop/items/{item}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void buy(Authentication authentication, @PathVariable ShopItem item) {
        shopService.buy(authentication.getName(), item);
    }

    @GetMapping(path = "/me/look", produces = MediaType.APPLICATION_JSON_VALUE)
    Look getLook(Authentication authentication) {
        var userId = userDirectory.getUserId(authentication.getName());
        return lookDirectory.findLooks(List.of(userId)).getOrDefault(userId, Look.PLAIN);
    }

    @PutMapping("/me/look")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void wear(
            Authentication authentication,
            @RequestBody Look look,
            @RequestParam(defaultValue = "false") boolean buyMissing) {
        shopService.wear(authentication.getName(), look, buyMissing);
    }

    @GetMapping("/me/showcase")
    Showcase getOwnShowcase(Authentication authentication) {
        return shopService.getShowcase(userDirectory.getUserId(authentication.getName()));
    }

    @PutMapping("/me/showcase")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void chooseShowcase(Authentication authentication, @RequestBody ShowcaseChoice choice) {
        shopService.chooseShowcase(authentication.getName(), choice);
    }

    @GetMapping("/players/{userId}/showcase")
    Showcase getShowcase(@PathVariable UUID userId) {
        return shopService.getShowcase(userId);
    }

    /** For everyone who is logged in: they already know the ID from a lobby, and a look says nothing about a person. */
    @GetMapping(path = "/looks", produces = MediaType.APPLICATION_JSON_VALUE)
    List<PlayerLook> findLooks(@RequestParam List<UUID> userIds) {
        return lookDirectory.findLooks(userIds).entrySet().stream()
                .map(entry -> new PlayerLook(entry.getKey(), entry.getValue()))
                .toList();
    }
}
