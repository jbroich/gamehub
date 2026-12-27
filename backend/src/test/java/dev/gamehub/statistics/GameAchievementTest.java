package dev.gamehub.statistics;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.session.SessionTest;
import dev.gamehub.support.Browser;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Achievements that a game defines and reports on its own. */
class GameAchievementTest extends SessionTest {

    private static Map<String, Object> createAchievement(String id) {
        return Map.of("id", id, "name", "Name of " + id, "description", "How to get " + id);
    }

    /** A new version of the current game. */
    private void publishVersion(String version, String... achievementIds) {
        IMAGE_REGISTRY.pushImage("dev/" + slug, version, version, "amd64", "arm64");
        var manifest = createManifest(version);
        manifest.put(
                "achievements",
                Arrays.stream(achievementIds)
                        .map(GameAchievementTest::createAchievement)
                        .toList());
        assertThat(approve(submit(manifest).parseJson()).status()).isEqualTo(204);
    }

    /** Mia wins against Jonas. Returns the ID of the session. */
    private String play(JsonNode lobby, String... achievementIdsOfMia) {
        setReady(jonas, lobby, true);
        var sessionId = startRunningGame(mia, lobby);
        var instance = connectInstance(sessionId);
        instance.redeem(requestCode(mia, sessionId));
        instance.redeem(requestCode(jonas, sessionId));
        var result = """
                {"outcome": "COMPLETED", "players": [
                    {"playerId": "%s", "placement": 1, "achievements": %s},
                    {"playerId": "%s", "placement": 2}]}""".formatted(
                instance.findHostPlayerId(), toJson(List.of(achievementIdsOfMia)), instance.findOtherPlayerId());
        var answer = instance.submitResult(result);
        assertThat(answer.status()).as(answer.body()).isEqualTo(200);
        return sessionId;
    }

    private static JsonNode getAchievements(Browser player) {
        return player.callApi("/api/v1/me/achievements").parseJson();
    }

    /** For example {@code all-correct yes}. */
    private static List<String> describeGame(Browser player) {
        return getAchievements(player)
                .path("games")
                .path(0)
                .path("achievements")
                .valueStream()
                .map(achievement ->
                        achievement.path("id").asString() + (achievement.has("achievedAt") ? " yes" : " no"))
                .toList();
    }

    @Test
    void aGameRewardsItsPlayers() {
        var lobby = createReadyLobby(mia, jonas);
        publishVersion("1.1.0", "z-first", "a-second");

        var sessionId = play(lobby, "z-first");

        assertThat(describeGame(mia)).containsExactly("z-first yes", "a-second no");
        assertThat(describeGame(jonas)).containsExactly("z-first no", "a-second no");
        var game = getAchievements(mia).path("games").path(0);
        assertThat(game.path("slug").asString()).isEqualTo(slug);
        assertThat(game.path("name").asString()).isEqualTo("Test Game 1.1.0");
        // 10 for the session, 5 for Jonas, 50 each for the first session and the first win.
        assertThat(getAchievements(mia).path("volts").asInt()).isEqualTo(115 + 50);

        var reward = mia.callApi("/api/v1/me/rewards/" + sessionId).parseJson();
        assertThat(reward.path("volts").asInt()).isEqualTo(165);
        assertThat(reward.path("newGameAchievements").toString())
                .isEqualTo("[{\"name\":\"Name of z-first\",\"description\":\"How to get z-first\"}]");
        assertThat(mia.callApi("/api/v1/me/shop").parseJson().path("balance").asInt())
                .isEqualTo(165);
    }

    @Test
    void anAchievementIsOnlyNewOnce() {
        var lobby = createReadyLobby(mia, jonas);
        publishVersion("1.1.0", "lucky");
        play(lobby, "lucky");

        var secondSessionId = play(lobby, "lucky");

        var reward = mia.callApi("/api/v1/me/rewards/" + secondSessionId).parseJson();
        assertThat(reward.path("volts").asInt()).isEqualTo(15);
        assertThat(reward.path("newGameAchievements")).isEmpty();
    }

    /** A game without achievements, like all from before, and one with a typo. */
    @Test
    void unknownAchievementsCostNobodyTheResult() {
        var lobby = createReadyLobby(mia, jonas);

        play(lobby, "typo");

        assertThat(getSession(mia, lobby).path("status").asString()).isEqualTo("COMPLETED");
        assertThat(getAchievements(mia).path("volts").asInt()).isEqualTo(115);
        assertThat(getAchievements(mia).path("games")).isEmpty();
    }

    @Test
    void nobodyLosesWhatALaterVersionRemoves() {
        var lobby = createReadyLobby(mia, jonas);
        publishVersion("1.1.0", "old", "kept");
        play(lobby, "old");

        publishVersion("1.2.0", "new", "kept");

        assertThat(describeGame(mia)).containsExactly("new no", "kept no", "old yes");
        assertThat(describeGame(jonas)).containsExactly("new no", "kept no");
        assertThat(getAchievements(mia).path("volts").asInt()).isEqualTo(165);
    }

    /** What an admin never approved does not count, even if the game already reports it. */
    @Test
    void anAchievementNeedsAnApprovedVersion() {
        var lobby = createReadyLobby(mia, jonas);
        IMAGE_REGISTRY.pushImage("dev/" + slug, "1.1.0", "1.1.0", "amd64", "arm64");
        var manifest = createManifest("1.1.0");
        manifest.put("achievements", List.of(createAchievement("lucky")));
        var submittedVersion = submit(manifest).parseJson();

        play(lobby, "lucky");
        assertThat(getAchievements(mia).path("games")).isEmpty();

        approve(submittedVersion);
        assertThat(describeGame(mia)).containsExactly("lucky yes");
    }
}
