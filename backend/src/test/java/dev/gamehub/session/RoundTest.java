package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import java.util.List;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;

/** Players play several rounds in a row and stay in the game. */
class RoundTest extends SessionTest {

    private static final String ENDED = "{\"outcome\": \"ENDED\"}";

    private JsonNode lobby;
    private String sessionId;
    private GameInstance instance;
    private String miaId;
    private String jonasId;

    @BeforeEach
    void bothEnterTheGame() {
        lobby = createReadyLobby(mia, jonas);
        sessionId = startRunningGame(mia, lobby);
        instance = connectInstance(sessionId);
        instance.redeem(requestCode(mia, sessionId));
        instance.redeem(requestCode(jonas, sessionId));
        miaId = instance.findHostPlayerId();
        jonasId = instance.findOtherPlayerId();
    }

    private static String createPlayer(String playerId, int placement) {
        return "{\"playerId\": \"%s\", \"placement\": %d}".formatted(playerId, placement);
    }

    private String createRound(String winnerId, String loserId) {
        return createPlayer(winnerId, 1) + "," + createPlayer(loserId, 2);
    }

    private void play(int round, String winnerId, String loserId) {
        var answer = instance.submitRound(round, createRound(winnerId, loserId));
        assertThat(answer.status()).as(answer.body()).isEqualTo(200);
    }

    private int getVolts(Browser player) {
        return player.callApi("/api/v1/me/achievements")
                .parseJson()
                .path("volts")
                .asInt();
    }

    /** For example {@code 3 points, 2 wins, 5 sessions}. */
    private String describeStanding(Browser player) {
        return player.callApi("/api/v1/leaderboard?period=ALL&gameSlug=" + slug)
                .parseJson()
                .path("entries")
                .valueStream()
                .filter(entry -> entry.path("you").asBoolean())
                .map(entry -> entry.path("points").asInt() + " points, "
                        + entry.path("wins").asInt() + " wins, "
                        + entry.path("sessions").asInt() + " sessions")
                .findFirst()
                .orElse("missing");
    }

    @Test
    void theSessionGoesOnAndTheLobbyShowsTheLastRound() {
        play(1, miaId, jonasId);
        play(2, jonasId, miaId);

        assertThat(instance.sendHeartbeat().body()).contains("CONTINUE");
        var session = getSession(mia, lobby);
        assertThat(session.path("status").asString()).isEqualTo("RUNNING");
        assertThat(session.path("rounds").asInt()).isEqualTo(2);
        assertThat(session.path("results").path(0).path("displayName").asString())
                .startsWith("jonas-");

        assertThat(instance.submitResult(ENDED).status()).isEqualTo(200);
        assertThat(instance.submitResult(ENDED).status()).as("again").isEqualTo(200);

        assertThat(instance.sendHeartbeat().body()).contains("SHUTDOWN");
        var endedSession = getSession(mia, lobby);
        assertThat(endedSession.path("status").asString()).isEqualTo("COMPLETED");
        assertThat(endedSession.path("results")).isEqualTo(session.path("results"));
        assertThat(getLobby(mia, lobby).path("status").asString()).isEqualTo("OPEN");
        assertThat(instance.submitResult(createResult(instance)).getCode()).isEqualTo("RESULT_CONFLICT");
    }

    @Test
    void everyRoundCountsLikeASession() {
        play(1, miaId, jonasId);
        // 10 for the round, 5 for Jonas, 50 each for the first session and the first win.
        assertThat(getVolts(mia)).as("right away").isEqualTo(115);

        play(2, miaId, jonasId);
        play(3, miaId, jonasId);
        instance.submitResult(ENDED);

        assertThat(describeStanding(mia)).isEqualTo("3 points, 3 wins, 3 sessions");
        assertThat(describeStanding(jonas)).isEqualTo("0 points, 0 wins, 3 sessions");
        // The third win in a row brings another 100.
        assertThat(getVolts(mia)).isEqualTo(3 * 15 + 50 + 50 + 100);
        var reward = mia.callApi("/api/v1/me/rewards/" + sessionId).parseJson();
        assertThat(reward.path("volts").asInt()).as("of all rounds").isEqualTo(245);
        assertThat(reward.path("newAchievements").toString())
                .isEqualTo("[\"FIRST_SESSION\",\"FIRST_WIN\",\"THREE_WINS_IN_A_ROW\"]");
    }

    /** The main reason to submit rounds one by one. */
    @Test
    void roundsStayWhateverHappensToTheSession() {
        play(1, miaId, jonasId);

        requestCancel(mia, sessionId);

        var session = getSession(jonas, lobby);
        assertThat(session.path("endReason").asString()).isEqualTo("CANCELLED_BY_HOST");
        assertThat(session.path("results")).hasSize(2);
        assertThat(describeStanding(mia)).isEqualTo("1 points, 1 wins, 1 sessions");
        assertThat(instance.submitRound(1, createRound(miaId, jonasId)).status())
                .as("the answer may have got lost")
                .isEqualTo(200);
        assertThat(instance.submitRound(2, createRound(miaId, jonasId)).getCode())
                .isEqualTo("SESSION_ENDED");
        assertThat(instance.submitResult(ENDED).getCode()).isEqualTo("SESSION_ENDED");
    }

    @Test
    void aFinalResultCountsAsOneMoreRound() {
        play(1, jonasId, miaId);

        assertThat(instance.submitResult(createResult(instance)).status()).isEqualTo(200);

        assertThat(describeStanding(mia)).isEqualTo("1 points, 1 wins, 2 sessions");
        assertThat(getSession(mia, lobby)
                        .path("results")
                        .path(0)
                        .path("displayName")
                        .asString())
                .startsWith("mia-");
    }

    /** Whoever left before does not lose it, and nobody can win against nobody. */
    @Test
    void onlyThoseWhoPlayedARoundAreInIt() {
        play(1, miaId, jonasId);

        assertThat(instance.submitRound(2, createPlayer(jonasId, 1)).status()).isEqualTo(200);

        assertThat(describeStanding(mia)).isEqualTo("1 points, 1 wins, 1 sessions");
        assertThat(describeStanding(jonas)).isEqualTo("0 points, 0 wins, 1 sessions");
    }

    @Test
    void theSameRoundCountsOnce() {
        var sameRound = List.<Supplier<Browser.Page>>of(
                () -> instance.submitRound(1, createRound(miaId, jonasId)),
                () -> instance.submitRound(1, createPlayer(jonasId, 2) + "," + createPlayer(miaId, 1)),
                () -> instance.submitRound(1, createRound(miaId, jonasId)));

        assertThat(sendTogether(sameRound)).containsOnly(200);

        assertThat(getSession(mia, lobby).path("rounds").asInt()).isEqualTo(1);
        assertThat(instance.submitRound(1, createRound(jonasId, miaId)).getCode())
                .isEqualTo("RESULT_CONFLICT");
        assertThat(describeStanding(mia)).isEqualTo("1 points, 1 wins, 1 sessions");
    }

    @Test
    void aRoundOnlyHasParticipants() {
        assertThat(instance.submitRound(1, createPlayer("p_stranger", 1)).getCode())
                .isEqualTo("RESULT_INVALID");
        assertThat(instance.submitRound(1, createPlayer(miaId, 1) + "," + createPlayer(miaId, 1))
                        .getCode())
                .isEqualTo("RESULT_INVALID");
        assertThat(instance.submitRound(1, "").getCode()).isEqualTo("REQUEST_INVALID");

        assertThat(getSession(mia, lobby).path("rounds").asInt()).isZero();
        assertThat(getSession(mia, lobby).path("status").asString()).isEqualTo("RUNNING");
    }

    /** For games without winners, or that do not want to report them. */
    @Test
    void aGameNeedsNoResultAtAll() {
        assertThat(instance.submitResult(ENDED).status()).isEqualTo(200);

        var session = getSession(mia, lobby);
        assertThat(session.path("status").asString()).isEqualTo("COMPLETED");
        assertThat(session.has("endReason")).as("nothing went wrong").isFalse();
        assertThat(session.path("rounds").asInt()).isZero();
        assertThat(session.path("results")).isEmpty();
        assertThat(getLobby(mia, lobby).path("status").asString()).isEqualTo("OPEN");
        assertThat(describeStanding(mia)).isEqualTo("missing");
        assertThat(mia.callApi("/api/v1/me/rewards/" + sessionId).getCode()).isEqualTo("NO_REWARD");
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "1001", "-1", "1.5", "one", "99999999999"})
    void aRoundNeedsANumber(String round) {
        var body = "{\"players\": [" + createRound(miaId, jonasId) + "]}";

        var answer = instance.send("PUT", "/game-api/v1/rounds/" + round, body, "application/json");

        assertThat(answer.status()).isEqualTo(400);
        assertThat(answer.getCode()).isEqualTo("REQUEST_INVALID");
    }

    @Test
    void aDeletedAccountDisappearsFromTheRounds() {
        play(1, miaId, jonasId);

        jonas.callApi("DELETE", "/api/v1/me", null);

        var loser = getSession(mia, lobby).path("results").path(1);
        assertThat(loser.path("placement").asInt()).isEqualTo(2);
        assertThat(loser.has("userId")).isFalse();
        assertThat(loser.has("displayName")).isFalse();
        assertThat(describeStanding(mia)).isEqualTo("1 points, 1 wins, 1 sessions");
    }
}
