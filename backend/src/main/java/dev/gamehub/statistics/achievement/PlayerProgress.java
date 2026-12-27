package dev.gamehub.statistics.achievement;

import dev.gamehub.statistics.result.PlayerResult;
import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;

/**
 * Follows a player from their first session to the last one. The same sessions always lead to the same achievements and
 * the same volts, so nothing has to be stored. See ADR 026.
 */
class PlayerProgress {

    private static final int VOLTS_PER_SESSION = 10;
    private static final int VOLTS_PER_BEATEN_PLAYER = 5;

    /** Otherwise, somebody with two accounts could get rich by starting games over and over. */
    private static final int REWARDED_SESSIONS_PER_DAY = 20;

    /** The same for all, because developers would otherwise decide about the prices in the shop. */
    static final int VOLTS_PER_GAME_ACHIEVEMENT = 50;

    /** As many as a manifest can have. New ones in every version would otherwise be an endless source. */
    private static final int REWARDED_ACHIEVEMENTS_PER_GAME = 10;

    private final Function<Instant, LocalDate> findDay;
    private final Map<UUID, Set<String>> knownGameAchievements;

    private final Map<Achievement, Instant> achievedAt = new EnumMap<>(Achievement.class);
    private final Map<Achievement, Integer> bestProgress = new EnumMap<>(Achievement.class);
    private final Map<UUID, Map<String, Instant>> gameAchievementsByGame = new HashMap<>();
    private final Map<LocalDate, Integer> sessionsByDay = new HashMap<>();
    private final Set<UUID> playedGameIds = new HashSet<>();
    private final Set<UUID> wonGameIds = new HashSet<>();
    private int sessions;
    private int winsInARow;
    private int secondPlaces;
    private int volts;

    /**
     * @param findDay the day of a moment for the players
     * @param knownGameAchievements IDs by game. Games may report others by mistake.
     */
    PlayerProgress(Function<Instant, LocalDate> findDay, Map<UUID, Set<String>> knownGameAchievements) {
        this.findDay = findDay;
        this.knownGameAchievements = knownGameAchievements;
    }

    /** @param result later than all before */
    void add(PlayerResult result) {
        sessions++;
        playedGameIds.add(result.gameId());
        winsInARow = result.isWin() ? winsInARow + 1 : 0;
        if (result.isWin()) wonGameIds.add(result.gameId());
        if (result.placement() == 2) secondPlaces++;

        var sessionsToday = sessionsByDay.merge(findDay.apply(result.endedAt()), 1, Integer::sum);
        if (sessionsToday <= REWARDED_SESSIONS_PER_DAY) {
            volts += VOLTS_PER_SESSION + VOLTS_PER_BEATEN_PLAYER * result.beatenPlayers();
        }
        for (var achievement : Achievement.values()) {
            recordProgress(achievement, getProgress(achievement, result), result.endedAt());
        }
        recordGameAchievements(result);
    }

    private void recordGameAchievements(PlayerResult result) {
        var knownIds = knownGameAchievements.getOrDefault(result.gameId(), Set.of());
        var achieved = gameAchievementsByGame.computeIfAbsent(result.gameId(), gameId -> new HashMap<>());
        for (var achievementId : result.gameAchievements()) {
            if (!knownIds.contains(achievementId) || achieved.containsKey(achievementId)) continue;
            if (achieved.size() < REWARDED_ACHIEVEMENTS_PER_GAME) volts += VOLTS_PER_GAME_ACHIEVEMENT;
            achieved.put(achievementId, result.endedAt());
        }
    }

    private int getProgress(Achievement achievement, PlayerResult result) {
        return switch (achievement) {
            case FIRST_SESSION, TWENTY_FIVE_SESSIONS, HUNDRED_SESSIONS -> sessions;
            case FIRST_WIN, THREE_GAMES_WON -> wonGameIds.size();
            case THREE_WINS_IN_A_ROW, FIVE_WINS_IN_A_ROW -> winsInARow;
            case BIG_WIN -> result.isWin() ? result.beatenPlayers() : 0;
            case THREE_GAMES_PLAYED -> playedGameIds.size();
            case FIVE_TIMES_SECOND -> secondPlaces;
        };
    }

    /** The best one counts, because a lost game does not undo three wins in a row. */
    private void recordProgress(Achievement achievement, int progress, Instant now) {
        bestProgress.merge(achievement, Math.min(progress, achievement.getTarget()), Math::max);
        if (progress < achievement.getTarget() || achievedAt.containsKey(achievement)) return;
        achievedAt.put(achievement, now);
        volts += achievement.getVolts();
    }

    int getVolts() {
        return volts;
    }

    int getBestProgress(Achievement achievement) {
        return bestProgress.getOrDefault(achievement, 0);
    }

    /** By their ID and when they were achieved. */
    Map<String, Instant> getGameAchievements(UUID gameId) {
        return Map.copyOf(gameAchievementsByGame.getOrDefault(gameId, Map.of()));
    }

    /** By when they were achieved. What is still missing is not in it. */
    Map<Achievement, Instant> getAchievedAt() {
        return Map.copyOf(achievedAt);
    }
}
