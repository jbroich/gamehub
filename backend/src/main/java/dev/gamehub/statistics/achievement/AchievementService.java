package dev.gamehub.statistics.achievement;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.registry.GameAchievement;
import dev.gamehub.registry.GameDirectory;
import dev.gamehub.session.SessionHistory;
import dev.gamehub.statistics.result.PlayerCalendar;
import dev.gamehub.statistics.result.PlayerResult;
import dev.gamehub.user.UserDirectory;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AchievementService {

    private final SessionHistory sessionHistory;
    private final GameDirectory gameDirectory;
    private final UserDirectory userDirectory;
    private final PlayerCalendar calendar;

    AchievementService(
            SessionHistory sessionHistory,
            GameDirectory gameDirectory,
            UserDirectory userDirectory,
            PlayerCalendar calendar) {
        this.sessionHistory = sessionHistory;
        this.gameDirectory = gameDirectory;
        this.userDirectory = userDirectory;
        this.calendar = calendar;
    }

    /**
     * @param volts what the player earned so far
     * @param games those the player knows already
     */
    record Achievements(
            int volts, List<AchievementDetails> achievements, int voltsPerGameAchievement, List<PlayedGame> games) {}

    /** A game with achievements of its own. */
    record PlayedGame(String slug, String name, List<GameAchievementDetails> achievements) {}

    /** @param achievedAt null until then */
    record GameAchievementDetails(
            String id,
            String name,
            String description,
            @Nullable Instant achievedAt) {}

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

    /** What a single session brought, with all of its rounds. */
    record SessionReward(int volts, List<Achievement> newAchievements, List<NewGameAchievement> newGameAchievements) {}

    record NewGameAchievement(String name, String description) {}

    @Transactional(readOnly = true)
    Achievements getAchievements(String keycloakSubject) {
        var results = findResults(userDirectory.getUserId(keycloakSubject));
        var gameAchievements = findGameAchievements(results);
        var progress = createProgress(gameAchievements);
        results.forEach(progress::add);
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
                        .toList(),
                PlayerProgress.VOLTS_PER_GAME_ACHIEVEMENT,
                gameAchievements.entrySet().stream()
                        .map(game -> describeGame(game.getKey(), game.getValue(), progress))
                        .filter(game -> !game.achievements().isEmpty())
                        .sorted(Comparator.comparing(PlayedGame::name))
                        .toList());
    }

    private PlayedGame describeGame(UUID gameId, List<GameAchievement> achievements, PlayerProgress progress) {
        var achievedAt = progress.getGameAchievements(gameId);
        var game = gameDirectory.getGame(gameId);
        return new PlayedGame(
                game.slug(),
                game.name(),
                achievements.stream()
                        // Nobody can get the others anymore.
                        .filter(achievement -> achievement.available() || achievedAt.containsKey(achievement.id()))
                        .map(achievement -> new GameAchievementDetails(
                                achievement.id(),
                                achievement.name(),
                                achievement.description(),
                                achievedAt.get(achievement.id())))
                        .toList());
    }

    private PlayerProgress createProgress(Map<UUID, List<GameAchievement>> gameAchievements) {
        return new PlayerProgress(
                calendar::getDay,
                gameAchievements.entrySet().stream()
                        .collect(Collectors.toMap(
                                Map.Entry::getKey,
                                game -> game.getValue().stream()
                                        .map(GameAchievement::id)
                                        .collect(Collectors.toSet()))));
    }

    private Map<UUID, List<GameAchievement>> findGameAchievements(List<PlayerResult> results) {
        return gameDirectory.findAchievements(
                results.stream().map(PlayerResult::gameId).collect(Collectors.toSet()));
    }

    @Transactional(readOnly = true)
    public Earnings getEarnings(UUID userId) {
        var results = findResults(userId);
        var progress = createProgress(findGameAchievements(results));
        results.forEach(progress::add);
        return new Earnings(progress.getVolts(), progress.getAchievedAt().keySet());
    }

    /**
     * Adds up all rounds of the session, also while it is still going on. Refuses with {@code NO_REWARD} if the player
     * has finished none.
     */
    @Transactional(readOnly = true)
    SessionReward getReward(String keycloakSubject, UUID sessionId) {
        var results = findResults(userDirectory.getUserId(keycloakSubject));
        var gameAchievements = findGameAchievements(results);
        var progress = createProgress(gameAchievements);
        var volts = 0;
        var newAchievements = new TreeSet<Achievement>();
        var newGameAchievements = new ArrayList<NewGameAchievement>();
        var hasFinishedRound = false;
        for (var result : results) {
            var voltsBefore = progress.getVolts();
            var achievedBefore = progress.getAchievedAt().keySet();
            var achievedInGameBefore = progress.getGameAchievements(result.gameId());
            progress.add(result);
            if (!result.sessionId().equals(sessionId)) continue;

            hasFinishedRound = true;
            volts += progress.getVolts() - voltsBefore;
            progress.getAchievedAt().keySet().stream()
                    .filter(achievement -> !achievedBefore.contains(achievement))
                    .forEach(newAchievements::add);
            var achievedInGame = progress.getGameAchievements(result.gameId());
            gameAchievements.getOrDefault(result.gameId(), List.of()).stream()
                    .filter(achievement -> achievedInGame.containsKey(achievement.id()))
                    .filter(achievement -> !achievedInGameBefore.containsKey(achievement.id()))
                    .map(achievement -> new NewGameAchievement(achievement.name(), achievement.description()))
                    .forEach(newGameAchievements::add);
        }
        if (!hasFinishedRound) {
            throw new ProblemException(HttpStatus.NOT_FOUND, "NO_REWARD", "You did not finish this session");
        }
        return new SessionReward(volts, List.copyOf(newAchievements), newGameAchievements);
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
