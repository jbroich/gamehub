package dev.gamehub.registry.developer;

import dev.gamehub.registry.game.GameDetails;
import dev.gamehub.registry.game.PreviewImage;
import dev.gamehub.registry.game.VersionDetails;
import java.io.IOException;
import java.util.List;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/v1/developer/games")
class DeveloperGameController {

    private final DeveloperGameService developerGameService;

    DeveloperGameController(DeveloperGameService developerGameService) {
        this.developerGameService = developerGameService;
    }

    record GameCreation(String slug, String description) {}

    record GameChange(String description) {}

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    List<GameDetails> findOwnGames(Authentication authentication) {
        return developerGameService.findOwnGames(authentication.getName());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    void createGame(Authentication authentication, @RequestBody GameCreation gameCreation) {
        developerGameService.createGame(authentication.getName(), gameCreation.slug(), gameCreation.description());
    }

    @PatchMapping("/{slug}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeGame(Authentication authentication, @PathVariable String slug, @RequestBody GameChange gameChange) {
        developerGameService.changeDescription(authentication.getName(), slug, gameChange.description());
    }

    /** The content type is only a claim, the format is recognized by the content. */
    @PutMapping(
            path = "/{slug}/image",
            consumes = {MediaType.IMAGE_PNG_VALUE, MediaType.IMAGE_JPEG_VALUE, "image/webp"})
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeImage(
            Authentication authentication,
            @PathVariable String slug,
            @RequestBody(required = false) InputStreamResource image)
            throws IOException {
        // One byte more is enough to notice that the file is too large.
        var content = image == null ? new byte[0] : image.getInputStream().readNBytes(PreviewImage.MAX_BYTES + 1);
        developerGameService.changeImage(authentication.getName(), slug, content);
    }

    @PostMapping(path = "/{slug}/versions", produces = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    VersionDetails submitVersion(
            Authentication authentication, @PathVariable String slug, @RequestBody JsonNode manifest) {
        return developerGameService.submitVersion(authentication.getName(), slug, manifest);
    }

    @PostMapping("/{slug}/versions/{version}/withdraw")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void withdrawVersion(Authentication authentication, @PathVariable String slug, @PathVariable String version) {
        developerGameService.withdrawVersion(authentication.getName(), slug, version);
    }
}
