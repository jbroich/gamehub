package dev.gamehub.registry.review;

import dev.gamehub.registry.game.GameDetails;
import dev.gamehub.registry.game.GameStatus;
import dev.gamehub.registry.game.VersionStatus;
import dev.gamehub.registry.game.VersionWithdrawal;
import dev.gamehub.registry.review.ReviewService.ReviewedVersion;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
class ReviewController {

    private final ReviewService reviewService;
    private final VersionWithdrawal versionWithdrawal;

    ReviewController(ReviewService reviewService, VersionWithdrawal versionWithdrawal) {
        this.reviewService = reviewService;
        this.versionWithdrawal = versionWithdrawal;
    }

    record Rejection(String reason) {}

    record GameStatusChange(GameStatus status) {}

    record AutomaticUpdatesChange(boolean enabled) {}

    @GetMapping(path = "/games", produces = MediaType.APPLICATION_JSON_VALUE)
    List<GameDetails> findAllGames() {
        return reviewService.findAllGames();
    }

    @GetMapping(path = "/versions", produces = MediaType.APPLICATION_JSON_VALUE)
    List<ReviewedVersion> findVersions(@RequestParam VersionStatus status) {
        return reviewService.findVersions(status);
    }

    @PostMapping("/versions/{versionId}/approve")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void approveVersion(Authentication authentication, @PathVariable UUID versionId) {
        reviewService.approveVersion(authentication.getName(), versionId);
    }

    @PostMapping("/versions/{versionId}/reject")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void rejectVersion(Authentication authentication, @PathVariable UUID versionId, @RequestBody Rejection rejection) {
        reviewService.rejectVersion(authentication.getName(), versionId, rejection.reason());
    }

    @PostMapping("/versions/{versionId}/withdraw")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void withdrawVersion(@PathVariable UUID versionId) {
        versionWithdrawal.withdrawVersion(versionId);
    }

    @PutMapping("/games/{slug}/status")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeGameStatus(@PathVariable String slug, @RequestBody GameStatusChange statusChange) {
        reviewService.changeGameStatus(slug, statusChange.status());
    }

    @PutMapping("/games/{slug}/automatic-updates")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeAutomaticUpdates(@PathVariable String slug, @RequestBody AutomaticUpdatesChange updatesChange) {
        reviewService.changeAutomaticUpdates(slug, updatesChange.enabled());
    }
}
