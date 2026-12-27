package dev.gamehub.statistics.achievement;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.statistics.result.PlayerResult;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class PlayerProgressTest {

    private static final UUID QUIZ = UUID.randomUUID();
    private static final UUID CHESS = UUID.randomUUID();
    private static final UUID POKER = UUID.randomUUID();

    private final PlayerProgress progress = new PlayerProgress(instant -> LocalDate.ofInstant(instant, ZoneOffset.UTC));
    private Instant now = Instant.parse("2026-12-01T12:00:00Z");

    /** One a day, unless a test says otherwise. */
    private void play(UUID gameId, int placement, int beatenPlayers) {
        progress.add(new PlayerResult(UUID.randomUUID(), gameId, now, placement, beatenPlayers));
        now = now.plus(Duration.ofDays(1));
    }

    private void win() {
        play(QUIZ, 1, 1);
    }

    private void lose() {
        play(QUIZ, 2, 0);
    }

    private void assertAchieved(Achievement... achievements) {
        assertThat(progress.getAchievedAt().keySet()).containsExactlyInAnyOrder(achievements);
    }

    @Test
    void theFirstSessionAndTheFirstWin() {
        lose();
        assertAchieved(Achievement.FIRST_SESSION);
        assertThat(progress.getVolts()).isEqualTo(10 + 50);

        win();
        assertAchieved(Achievement.FIRST_SESSION, Achievement.FIRST_WIN);
        assertThat(progress.getVolts()).isEqualTo(60 + 10 + 5 + 50);
    }

    @Test
    void aDefeatEndsASeriesButNotTheAchievement() {
        win();
        win();
        lose();
        win();
        win();
        assertThat(progress.getAchievedAt()).doesNotContainKey(Achievement.THREE_WINS_IN_A_ROW);
        assertThat(progress.getBestProgress(Achievement.THREE_WINS_IN_A_ROW)).isEqualTo(2);

        win();
        lose();

        assertThat(progress.getAchievedAt()).containsKey(Achievement.THREE_WINS_IN_A_ROW);
        assertThat(progress.getBestProgress(Achievement.FIVE_WINS_IN_A_ROW)).isEqualTo(3);
    }

    @Test
    void anAchievementCountsOnce() {
        for (var session = 0; session < 3; session++) win();
        var volts = progress.getVolts();
        var achievedAt = progress.getAchievedAt().get(Achievement.THREE_WINS_IN_A_ROW);

        win();

        assertThat(progress.getVolts()).isEqualTo(volts + 15);
        assertThat(progress.getAchievedAt()).containsEntry(Achievement.THREE_WINS_IN_A_ROW, achievedAt);
    }

    @Test
    void aBigWinNeedsFiveOpponents() {
        play(QUIZ, 1, 4);
        play(QUIZ, 2, 5);
        assertThat(progress.getAchievedAt()).doesNotContainKey(Achievement.BIG_WIN);

        play(QUIZ, 1, 5);

        assertThat(progress.getAchievedAt()).containsKey(Achievement.BIG_WIN);
    }

    @Test
    void differentGamesCountOnceEach() {
        play(QUIZ, 1, 1);
        play(QUIZ, 1, 1);
        play(CHESS, 2, 0);
        play(POKER, 1, 1);
        assertThat(progress.getAchievedAt())
                .containsKey(Achievement.THREE_GAMES_PLAYED)
                .doesNotContainKey(Achievement.THREE_GAMES_WON);

        play(CHESS, 1, 1);

        assertThat(progress.getAchievedAt()).containsKey(Achievement.THREE_GAMES_WON);
    }

    @Test
    void theEternalSecond() {
        for (var session = 0; session < 4; session++) lose();
        play(QUIZ, 3, 0);
        assertThat(progress.getBestProgress(Achievement.FIVE_TIMES_SECOND)).isEqualTo(4);

        lose();

        assertThat(progress.getAchievedAt()).containsKey(Achievement.FIVE_TIMES_SECOND);
    }

    @Test
    void manySessions() {
        for (var session = 0; session < 99; session++) play(QUIZ, 3, 0);
        assertAchieved(Achievement.FIRST_SESSION, Achievement.TWENTY_FIVE_SESSIONS);

        play(QUIZ, 3, 0);

        assertAchieved(Achievement.FIRST_SESSION, Achievement.TWENTY_FIVE_SESSIONS, Achievement.HUNDRED_SESSIONS);
        assertThat(progress.getBestProgress(Achievement.TWENTY_FIVE_SESSIONS))
                .as("never more than the target")
                .isEqualTo(25);
    }

    /** Sharing the first place with everybody is no win. */
    @Test
    void winningTogetherIsNoWin() {
        play(QUIZ, 1, 0);

        assertAchieved(Achievement.FIRST_SESSION);
    }

    @Test
    void afterTwentySessionsADayBringsNoMoreVolts() {
        var today = now;
        for (var session = 0; session < 20; session++) {
            now = today.plusSeconds(session);
            play(QUIZ, 3, 0);
        }
        assertThat(progress.getVolts()).isEqualTo(20 * 10 + 50);

        now = today.plusSeconds(30);
        play(QUIZ, 3, 1);
        assertThat(progress.getVolts()).isEqualTo(250);
        assertThat(progress.getBestProgress(Achievement.HUNDRED_SESSIONS))
                .as("achievements still count")
                .isEqualTo(21);

        play(QUIZ, 3, 1);
        assertThat(progress.getVolts()).as("the next day").isEqualTo(250 + 15);
    }
}
