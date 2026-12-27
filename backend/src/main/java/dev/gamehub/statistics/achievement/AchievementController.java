package dev.gamehub.statistics.achievement;

import dev.gamehub.statistics.achievement.AchievementService.Achievements;
import dev.gamehub.statistics.achievement.AchievementService.SessionReward;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Everybody only sees their own. */
@RestController
@RequestMapping("/api/v1")
class AchievementController {

    private final AchievementService achievementService;

    AchievementController(AchievementService achievementService) {
        this.achievementService = achievementService;
    }

    @GetMapping(path = "/me/achievements", produces = MediaType.APPLICATION_JSON_VALUE)
    Achievements getAchievements(Authentication authentication) {
        return achievementService.getAchievements(authentication.getName());
    }

    @GetMapping(path = "/me/rewards/{sessionId}", produces = MediaType.APPLICATION_JSON_VALUE)
    SessionReward getReward(Authentication authentication, @PathVariable UUID sessionId) {
        return achievementService.getReward(authentication.getName(), sessionId);
    }
}
