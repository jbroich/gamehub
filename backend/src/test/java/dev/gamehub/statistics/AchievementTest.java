package dev.gamehub.statistics;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.session.SessionTest;
import dev.gamehub.support.Browser;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Players see what they achieved and earned. The rules are part of PlayerProgressTest. */
class AchievementTest extends SessionTest {

    private static JsonNode getAchievements(Browser player) {
        var answer = player.callApi("/api/v1/me/achievements");
        assertThat(answer.status()).as(answer.body()).isEqualTo(200);
        return answer.parseJson();
    }

    private static List<String> findAchieved(Browser player) {
        return getAchievements(player)
                .path("achievements")
                .valueStream()
                .filter(achievement -> achievement.has("achievedAt"))
                .map(achievement -> achievement.path("achievement").asString())
                .toList();
    }

    private static Browser.Page requestReward(Browser player, String sessionId) {
        return player.callApi("/api/v1/me/rewards/" + sessionId);
    }

    /** Mia wins against Jonas. Returns the ID of the session. */
    private String play(JsonNode lobby) {
        setReady(jonas, lobby, true);
        var sessionId = startRunningGame(mia, lobby);
        var instance = connectInstance(sessionId);
        instance.redeem(requestCode(mia, sessionId));
        instance.redeem(requestCode(jonas, sessionId));
        assertThat(instance.submitResult(createResult(instance)).status()).isEqualTo(200);
        return sessionId;
    }

    @Test
    void beforeTheFirstSessionEverythingIsStillToCome() {
        var achievements = getAchievements(mia);

        assertThat(achievements.path("volts").asInt()).isZero();
        assertThat(achievements.path("achievements")).hasSize(10);
        assertThat(findAchieved(mia)).isEmpty();
    }

    @Test
    void aSessionBringsVoltsAndAchievements() {
        var sessionId = play(createReadyLobby(mia, jonas));

        assertThat(findAchieved(mia)).containsExactly("FIRST_SESSION", "FIRST_WIN");
        assertThat(getAchievements(mia).path("volts").asInt()).isEqualTo(115);
        assertThat(findAchieved(jonas)).containsExactly("FIRST_SESSION");
        assertThat(getAchievements(jonas).path("volts").asInt()).isEqualTo(60);

        var reward = requestReward(mia, sessionId).parseJson();
        assertThat(reward.path("volts").asInt()).isEqualTo(115);
        assertThat(reward.path("newAchievements").toString()).isEqualTo("[\"FIRST_SESSION\",\"FIRST_WIN\"]");
    }

    @Test
    void theRewardOfASessionStaysTheSame() {
        var lobby = createReadyLobby(mia, jonas);
        var firstSessionId = play(lobby);
        var secondSessionId = play(lobby);

        assertThat(requestReward(mia, secondSessionId).parseJson().path("volts").asInt())
                .isEqualTo(15);
        assertThat(requestReward(mia, secondSessionId).parseJson().path("newAchievements"))
                .isEmpty();
        assertThat(requestReward(mia, firstSessionId).parseJson().path("volts").asInt())
                .as("also after later ones")
                .isEqualTo(115);

        play(lobby);
        assertThat(findAchieved(mia)).contains("THREE_WINS_IN_A_ROW");
    }

    @Test
    void anAccountThatIsDeletedDoesNotTakeAwayWhatOthersAchieved() {
        play(createReadyLobby(mia, jonas));

        jonas.callApi("DELETE", "/api/v1/me", null);

        assertThat(findAchieved(mia)).containsExactly("FIRST_SESSION", "FIRST_WIN");
        assertThat(getAchievements(mia).path("volts").asInt()).isEqualTo(115);
    }

    @Test
    void thereIsNoRewardWithoutAResultOrForOthers() {
        var lobby = createReadyLobby(mia, jonas);
        var cancelledSessionId = startRunningGame(mia, lobby);
        connectInstance(cancelledSessionId).redeem(requestCode(mia, cancelledSessionId));
        requestCancel(mia, cancelledSessionId);
        var finishedSessionId = play(lobby);

        assertThat(requestReward(mia, cancelledSessionId).getCode()).isEqualTo("NO_REWARD");
        assertThat(requestReward(registerPlayer("lea"), finishedSessionId).getCode())
                .isEqualTo("NO_REWARD");
        assertThat(requestReward(mia, UUID.randomUUID().toString()).getCode()).isEqualTo("NO_REWARD");
    }

    @Test
    void visitorsHaveNone() {
        assertThat(openBrowser().callApi("/api/v1/me/achievements").status()).isEqualTo(401);
        assertThat(requestReward(openBrowser(), UUID.randomUUID().toString()).status())
                .isEqualTo(401);
    }
}
