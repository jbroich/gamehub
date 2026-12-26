package dev.gamehub.registry.catalog;

import dev.gamehub.registry.catalog.CatalogService.CatalogGame;
import dev.gamehub.registry.catalog.CatalogService.Viewer;
import java.util.List;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Also for visitors who are not logged in. */
@RestController
@RequestMapping("/api/v1/games")
class CatalogController {

    private final CatalogService catalogService;

    CatalogController(CatalogService catalogService) {
        this.catalogService = catalogService;
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    List<CatalogGame> findGames() {
        return catalogService.findGames();
    }

    @GetMapping(path = "/{slug}", produces = MediaType.APPLICATION_JSON_VALUE)
    CatalogGame getGame(@PathVariable String slug) {
        return catalogService.getGame(slug);
    }

    /** @param authentication null for visitors who are not logged in */
    @GetMapping(
            path = "/{slug}/image",
            produces = {MediaType.IMAGE_PNG_VALUE, MediaType.IMAGE_JPEG_VALUE, "image/webp"})
    ResponseEntity<byte[]> getImage(Authentication authentication, @PathVariable String slug) {
        var image = catalogService.getImage(slug, createViewer(authentication));
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(image.getContentType()))
                .body(image.getData());
    }

    private static Viewer createViewer(Authentication authentication) {
        if (authentication == null) return new Viewer(null, false);
        var isAdmin = authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
        return new Viewer(authentication.getName(), isAdmin);
    }
}
