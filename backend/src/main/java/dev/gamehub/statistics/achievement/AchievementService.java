package dev.gamehub.statistics.achievement;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.session.SessionHistory;
import dev.gamehub.statistics.result.PlayerCalendar;
import dev.gamehub.statistics.result.PlayerResult;
import dev.gamehub.user.UserDirectory;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AchievementService {

    private final SessionHistory sessionHistory;
    private final UserDirectory userDirectory;
    private final PlayerCalendar calendar;

    AchievementService(SessionHistory sessionHistory, UserDirectory userDirectory, PlayerCalendar calendar) {
        this.sessionHistory = sessionHistory;
        this.userDirectory = userDirectory;
        this.calendar = calendar;
    }

    /** @param volts what the player earned so far */
    record Achievements(int volts, List<AchievementDetails> achievements) {}

    /**
     * @param progress never more than the target
     * @param achievedAt null until then
     */
    record AchievementDetails(
            Achievement achievement,
            int volts,
            int progress,
            int target,
            @Nullable Instant achievedAt) {}

    /** What a single session brought. */
    record SessionReward(int volts, List<Achievement> newAchievements) {}

    @Transactional(readOnly = true)
    Achievements getAchievements(String keycloakSubject) {
        var progress = new PlayerProgress(calendar::getDay);
        findResults(userDirectory.getUserId(keycloakSubject)).forEach(progress::add);
        var achievedAt = progress.getAchievedAt();
        return new Achievements(
                progress.getVolts(),
                Arrays.stream(Achievement.values())
                        .map(achievement -> new AchievementDetails(
                                achievement,
                                achievement.getVolts(),
                                progress.getBestProgress(achievement),
                                achievement.getTarget(),
                                achievedAt.get(achievement)))
                        .toList());
    }

    @Transactional(readOnly = true)
    public Earnings getEarnings(UUID userId) {
        var progress = new PlayerProgress(calendar::getDay);
        findResults(userId).forEach(progress::add);
        return new Earnings(progress.getVolts(), progress.getAchievedAt().keySet());
    }

    /** Refuses with {@code NO_REWARD} if the session has no result or the player did not take part. */
    @Transactional(readOnly = true)
    SessionReward getReward(String keycloakSubject, UUID sessionId) {
        var progress = new PlayerProgress(calendar::getDay);
        for (var result : findResults(userDirectory.getUserId(keycloakSubject))) {
            var voltsBefore = progress.getVolts();
            var achievedBefore = progress.getAchievedAt().keySet();
            progress.add(result);
            if (!result.sessionId().equals(sessionId)) continue;
            return new SessionReward(
                    progress.getVolts() - voltsBefore,
                    progress.getAchievedAt().keySet().stream()
                            .filter(achievement -> !achievedBefore.contains(achievement))
                            .sorted()
                            .toList());
        }
        throw new ProblemException(HttpStatus.NOT_FOUND, "NO_REWARD", "You did not finish this session");
    }

    /** In the order in which they were played. */
    private List<PlayerResult> findResults(UUID userId) {
        return sessionHistory.findCompletedSessionsOf(userId).stream()
                .filter(PlayerResult::isCounted)
                .flatMap(session -> session.players().stream()
                        .filter(player -> userId.equals(player.userId()))
                        .map(player -> PlayerResult.describe(session, player)))
                .toList();
    }
}
