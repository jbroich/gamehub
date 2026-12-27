package dev.gamehub.statistics.leaderboard;

import dev.gamehub.statistics.leaderboard.LeaderboardService.Leaderboard;
import dev.gamehub.statistics.leaderboard.LeaderboardService.Period;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Only for players who are logged in, so that no names get onto the internet. */
@RestController
@RequestMapping("/api/v1/leaderboard")
class LeaderboardController {

    private final LeaderboardService leaderboardService;

    LeaderboardController(LeaderboardService leaderboardService) {
        this.leaderboardService = leaderboardService;
    }

    /** @param hidden whether others do not see this player in the leaderboards */
    record LeaderboardVisibility(boolean hidden) {}

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    Leaderboard getLeaderboard(
            Authentication authentication,
            @RequestParam Period period,
            @RequestParam(required = false) String gameSlug) {
        return leaderboardService.getLeaderboard(authentication.getName(), period, gameSlug);
    }

    @GetMapping(path = "/me", produces = MediaType.APPLICATION_JSON_VALUE)
    LeaderboardVisibility getVisibility(Authentication authentication) {
        return new LeaderboardVisibility(leaderboardService.isHidden(authentication.getName()));
    }

    @PutMapping("/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeVisibility(Authentication authentication, @RequestBody LeaderboardVisibility visibility) {
        leaderboardService.changeVisibility(authentication.getName(), visibility.hidden());
    }
}
