package dev.gamehub.statistics;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.session.SessionTest;
import dev.gamehub.support.Browser;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;

/** Players see how they did in all sessions so far. Each test looks at a game of its own. */
class LeaderboardTest extends SessionTest {

    private static final ZoneId TIME_ZONE = ZoneId.of("Europe/Berlin");

    private static Browser.Page request(Browser player, String period, String gameSlug) {
        var game = gameSlug == null ? "" : "&gameSlug=" + gameSlug;
        return player.callApi("/api/v1/leaderboard?period=" + period + game);
    }

    private JsonNode getEntries(Browser player, String period) {
        var answer = request(player, period, slug);
        assertThat(answer.status()).as(answer.body()).isEqualTo(200);
        return answer.parseJson().path("entries");
    }

    /** For example "1. mia 1 1 1 you", without the random part of the name. */
    private List<String> describeEntries(Browser player, String period) {
        return getEntries(player, period)
                .valueStream()
                .map(entry -> "%d. %s %d %d %d%s"
                        .formatted(
                                entry.path("rank").asInt(),
                                entry.path("displayName").asString().split("-")[0],
                                entry.path("points").asInt(),
                                entry.path("wins").asInt(),
                                entry.path("sessions").asInt(),
                                entry.path("you").asBoolean() ? " you" : ""))
                .toList();
    }

    /** Mia wins against Jonas. */
    private JsonNode play() {
        var lobby = createReadyLobby(mia, jonas);
        play(lobby, mia, jonas);
        return lobby;
    }

    private void play(JsonNode lobby, Browser... enteringPlayers) {
        var sessionId = startRunningGame(mia, lobby);
        var instance = connectInstance(sessionId);
        for (var player : enteringPlayers) instance.redeem(requestCode(player, sessionId));
        assertThat(instance.submitResult(createResult(instance)).status()).isEqualTo(200);
    }

    private static Browser.Page setHidden(Browser player, boolean hidden) {
        return player.callApi("PUT", "/api/v1/leaderboard/me", toJson(Map.of("hidden", hidden)));
    }

    @Test
    void aFinishedGameCounts() {
        play();

        assertThat(describeEntries(jonas, "ALL")).containsExactly("1. mia 1 1 1", "2. jonas 0 0 1 you");
        assertThat(describeEntries(mia, "MONTH")).containsExactly("1. mia 1 1 1 you", "2. jonas 0 0 1");
    }

    @Test
    void severalGamesAddUp() {
        var lobby = play();
        setReady(jonas, lobby, true);
        play(lobby, mia, jonas);

        assertThat(describeEntries(mia, "ALL")).containsExactly("1. mia 2 2 2 you", "2. jonas 0 0 2");
    }

    @Test
    void allGamesTogetherNameWhatWasPlayed() {
        play();

        var leaderboard = request(mia, "ALL", null).parseJson();

        assertThat(leaderboard
                        .path("games")
                        .valueStream()
                        .map(game -> game.path("slug").asString()))
                .contains(slug);
        assertThat(leaderboard
                        .path("entries")
                        .valueStream()
                        .filter(entry -> entry.path("you").asBoolean()))
                .singleElement()
                .satisfies(entry -> assertThat(entry.path("points").asInt()).isEqualTo(1));
    }

    @Test
    void aCancelledGameDoesNotCount() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        connectInstance(sessionId).redeem(requestCode(mia, sessionId));

        requestCancel(mia, sessionId);

        assertThat(getEntries(mia, "ALL")).isEmpty();
    }

    /** Otherwise, there would be points for opponents who were not even there. */
    @Test
    void whoeverNeverEnteredTheGameWasNotBeaten() {
        play(createReadyLobby(mia, jonas), mia);

        assertThat(getEntries(mia, "ALL")).isEmpty();
    }

    @Test
    void aNewMonthStartsFromTheBeginning() {
        play();
        var firstOfNextMonth = LocalDate.ofInstant(clock.instant(), TIME_ZONE)
                .withDayOfMonth(1)
                .plusMonths(1);
        // The month of the players, not the one of the server.
        var midnight = firstOfNextMonth.atStartOfDay(TIME_ZONE).toInstant();
        jdbc.sql("""
                        update session.game_session set ended_at = :endedAt
                        where game_id = (select id from registry.game where slug = :slug)""")
                .param("endedAt", midnight.minusSeconds(1).atOffset(ZoneOffset.UTC))
                .param("slug", slug)
                .update();
        assertThat(getEntries(mia, "MONTH")).hasSize(2);

        clock.advance(Duration.between(clock.instant(), midnight));

        var viewer = registerPlayer("viewer");
        assertThat(getEntries(viewer, "MONTH")).isEmpty();
        assertThat(getEntries(viewer, "ALL")).hasSize(2);
    }

    @Test
    void playersCanHideThemselves() {
        play();

        assertThat(setHidden(mia, true).status()).isEqualTo(204);

        assertThat(mia.callApi("/api/v1/leaderboard/me")
                        .parseJson()
                        .path("hidden")
                        .asBoolean())
                .isTrue();
        assertThat(describeEntries(jonas, "ALL"))
                .as("without a gap that gives it away")
                .containsExactly("1. jonas 0 0 1 you");
        assertThat(describeEntries(mia, "ALL")).as("also for themselves").containsExactly("1. jonas 0 0 1");

        setHidden(mia, true);
        setHidden(mia, false);

        assertThat(describeEntries(jonas, "ALL")).containsExactly("1. mia 1 1 1", "2. jonas 0 0 1 you");
    }

    @Test
    void whoeverDeletesTheirAccountDisappears() {
        play();
        setHidden(jonas, true);
        var hiddenBefore = countHiddenPlayers();

        jonas.callApi("DELETE", "/api/v1/me", null);

        assertThat(describeEntries(mia, "ALL")).containsExactly("1. mia 1 1 1 you");
        assertThat(countHiddenPlayers()).isEqualTo(hiddenBefore - 1);
    }

    private int countHiddenPlayers() {
        return jdbc.sql("select count(*) from statistics.hidden_player")
                .query(Integer.class)
                .single();
    }

    @Test
    void theAnswerContainsNoIds() {
        play();

        assertThat(getEntries(mia, "ALL").path(0).propertyNames())
                .containsExactlyInAnyOrder("rank", "displayName", "look", "points", "wins", "sessions", "you");
    }

    @Test
    void namesDoNotGetOntoTheInternet() {
        var stranger = openBrowser();

        assertThat(request(stranger, "ALL", null).status()).isEqualTo(401);
        assertThat(stranger.callApi("/api/v1/leaderboard/me").status()).isEqualTo(401);
        assertThat(setHidden(stranger, true).status()).isIn(401, 403);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "YEAR"})
    void anUnknownPeriodIsRefused(String period) {
        assertThat(request(mia, period, null).status()).isEqualTo(400);
    }

    @Test
    void aGameThatNobodyPlayedHasNoEntries() {
        assertThat(request(mia, "ALL", "does-not-exist").parseJson().path("entries"))
                .isEmpty();
    }
}
