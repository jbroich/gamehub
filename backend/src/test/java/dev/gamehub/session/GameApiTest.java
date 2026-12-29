package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/** What games do with the Game API. {@link GameInstance} compares every answer with the contract. */
class GameApiTest extends SessionTest {

    private void assertTokenIsRefused(String authorization) {
        var instance = new GameInstance(getGameApiPort(), authorization);
        for (var operation : GameApiContract.findOperations()) {
            var answer = instance.call(operation, operation.startsWith("GET") ? null : "{}");
            assertThat(answer.status())
                    .as("%s with %s", operation, authorization)
                    .isEqualTo(401);
            assertThat(answer.getCode()).isEqualTo("TOKEN_INVALID");
        }
    }

    private static String createResult(String hostResult, String otherResult, GameInstance instance) {
        return """
                {"outcome": "COMPLETED", "players": [{"playerId": "%s", %s}, {"playerId": "%s", %s}]}""".formatted(instance.findHostPlayerId(), hostResult, instance.findOtherPlayerId(), otherResult);
    }

    private static void assertRefused(GameInstance instance, String result, int status, String code) {
        var answer = instance.submitResult(result);
        assertThat(answer.status()).as("%s: %s", result, answer.body()).isEqualTo(status);
        assertThat(answer.getCode()).isEqualTo(code);
        assertThat(answer.parseJson().path("detail").asString()).isNotEmpty();
    }

    @Test
    void theComparisonWithTheContractFindsMistakes() {
        assertThat(GameApiContract.findOperations())
                .containsExactlyInAnyOrder(
                        "GET /session",
                        "POST /tickets/redeem",
                        "POST /heartbeat",
                        "PUT /result",
                        "PUT /rounds/{round}");
        assertThat(GameApiContract.findRequestErrors("PUT /result", "{\"outcome\":\"ABORTED\"}"))
                .isNotEmpty();
        GameApiContract.assertAnswerMatches("POST /heartbeat", 200, "application/json", "{\"action\":\"SHUTDOWN\"}");
        assertThatThrownBy(() -> GameApiContract.assertAnswerMatches(
                        "POST /heartbeat", 200, "application/json", "{\"action\":\"STOP\"}"))
                .isInstanceOf(AssertionError.class);
        assertThatThrownBy(() -> GameApiContract.assertAnswerMatches("POST /heartbeat", 409, "", ""))
                .isInstanceOf(AssertionError.class);
    }

    @Test
    void aGameLearnsWhoTakesPartBeforeItIsReady() {
        var sessionId = startGame(mia, createReadyLobby(mia, jonas));

        var session = connectInstance(sessionId).getSession().parseJson();

        assertThat(session.path("sessionId").asString()).isEqualTo(sessionId);
        assertThat(session.path("gameId").asString()).isEqualTo(slug);
        assertThat(session.path("gameVersion").asString()).isEqualTo("1.0.0");
        assertThat(session.path("players")).hasSize(2);
        assertThat(connectInstance(sessionId).getSession().parseJson()).isEqualTo(session);
    }

    @Test
    void gamesDoNotLearnTheIdsOfTheHub() {
        var lobby = createReadyLobby(mia, jonas);
        var instance = connectInstance(startRunningGame(mia, lobby));

        assertThat(instance.getSession().body())
                .doesNotContain(getUserIds(getLobby(mia, lobby)))
                .doesNotContain(getId(lobby));
    }

    @Test
    void theHeartbeatContinuesUntilTheSessionEnds() {
        var sessionId = startGame(mia, createReadyLobby(mia, jonas));
        var instance = connectInstance(sessionId);

        assertThat(instance.sendHeartbeat().body()).isEqualTo("{\"action\":\"CONTINUE\"}");
        markRunning(sessionId);
        assertThat(instance.sendHeartbeat().body()).isEqualTo("{\"action\":\"CONTINUE\"}");

        instance.submitResult(createResult(instance));
        assertThat(instance.sendHeartbeat().body()).isEqualTo("{\"action\":\"SHUTDOWN\"}");
    }

    @Test
    void onlyTheRightTokenIsAccepted() {
        var sessionId = startRunningGame();
        var token = createInstanceToken(sessionId);
        var signature = token.substring(token.indexOf('.') + 1);
        var unknownSessionId = UUID.randomUUID().toString();

        assertTokenIsRefused(null);
        assertTokenIsRefused("");
        assertTokenIsRefused("Bearer");
        assertTokenIsRefused("Basic " + token);
        assertTokenIsRefused(token);
        assertTokenIsRefused("Bearer " + sessionId);
        assertTokenIsRefused("Bearer " + sessionId + ".");
        assertTokenIsRefused("Bearer ." + signature);
        assertTokenIsRefused("Bearer x" + token);
        assertTokenIsRefused("Bearer " + token + "x");
        assertTokenIsRefused("Bearer " + token.toUpperCase());
        assertTokenIsRefused("Bearer " + sessionId + "." + signature.substring(1));
        // A correct signature for a session that does not exist, and the signature of another session.
        assertTokenIsRefused("Bearer " + createInstanceToken(unknownSessionId));
        assertTokenIsRefused("Bearer " + unknownSessionId + "." + signature);

        assertThat(new GameInstance(getGameApiPort(), "bearer " + token)
                        .getSession()
                        .status())
                .isEqualTo(200);
    }

    @Test
    void aTokenOnlyLeadsToItsOwnSession() {
        var lobby = createReadyLobby(mia, jonas);
        var instance = connectInstance(startRunningGame(mia, lobby));
        var lea = registerPlayer("lea");
        var otherLobby = createReadyLobby(lea, registerPlayer("ben"));
        var otherInstance = connectInstance(startRunningGame(lea, otherLobby));

        assertRefused(instance, createResult(otherInstance), 422, "RESULT_INVALID");
        assertThat(instance.submitResult(createResult(instance)).status()).isEqualTo(200);

        assertThat(getSession(mia, lobby).path("status").asString()).isEqualTo("COMPLETED");
        assertThat(getSession(lea, otherLobby).path("status").asString()).isEqualTo("RUNNING");
    }

    /** As long as games try to deliver their result. */
    @Test
    void aTokenExpiresAWhileAfterTheEnd() {
        var sessionId = startRunningGame();
        var instance = connectInstance(sessionId);
        var result = createResult(instance);
        clock.advance(Duration.ofMinutes(30));
        assertThat(instance.submitResult(result).status()).isEqualTo(200);

        clock.advance(Duration.ofSeconds(290));
        assertThat(instance.submitResult(result).status()).isEqualTo(200);
        assertThat(instance.sendHeartbeat().body()).contains("SHUTDOWN");
        clock.advance(Duration.ofSeconds(11));

        assertTokenIsRefused("Bearer " + createInstanceToken(sessionId));
    }

    @Test
    void theLobbyShowsTheResult() {
        var lobby = createReadyLobby(mia, jonas);
        var instance = connectInstance(startRunningGame(mia, lobby));

        var answer = instance.submitResult(createResult(instance));

        assertThat(answer.status()).isEqualTo(200);
        var session = getSession(jonas, lobby);
        assertThat(session.path("status").asString()).isEqualTo("COMPLETED");
        assertThat(session.has("endReason")).isFalse();
        var winner = session.path("results").path(0);
        assertThat(winner.path("userId").asString()).isEqualTo(getOwnUserId(getLobby(mia, lobby)));
        assertThat(winner.path("displayName").asString()).startsWith("mia-");
        assertThat(winner.path("placement").asInt()).isEqualTo(1);
        assertThat(winner.path("score").asInt()).isEqualTo(1200);
        assertThat(winner.path("finished").asBoolean()).isTrue();
        var second = session.path("results").path(1);
        assertThat(second.path("placement").asInt()).isEqualTo(2);
        assertThat(second.has("score")).isFalse();
        assertThat(second.path("finished").asBoolean(true)).isFalse();
    }

    @Test
    void theSameResultCanBeSentAgain() {
        var lobby = createReadyLobby(mia, jonas);
        var instance = connectInstance(startRunningGame(mia, lobby));
        var hostPlayerId = instance.findHostPlayerId();
        var otherPlayerId = instance.findOtherPlayerId();
        instance.submitResult(createResult("\"placement\": 1, \"score\": 5", "\"placement\": 2", instance));
        var lobbyBefore = getLobby(mia, lobby);

        var otherOrder = """
                {"players": [
                    {"finished": true, "placement": 2, "playerId": "%s"},
                    {"score": 5, "placement": 1, "playerId": "%s"}], "outcome": "COMPLETED"}""".formatted(otherPlayerId, hostPlayerId);
        assertThat(instance.submitResult(otherOrder).status()).isEqualTo(200);

        assertThat(getLobby(mia, lobby)).isEqualTo(lobbyBefore);
    }

    @Test
    void theOrderOfAchievementsDoesNotMatter() {
        var instance = connectInstance(startRunningGame());
        var achievements = "\"placement\": 1, \"achievements\": ";
        for (var sameResult : new String[] {"[\"lucky\", \"fast\"]", "[\"fast\", \"lucky\"]"}) {
            var result = createResult(achievements + sameResult, "\"placement\": 2, \"achievements\": []", instance);
            assertThat(instance.submitResult(result).status()).isEqualTo(200);
        }
        assertThat(instance.submitResult(createResult(achievements + "[\"fast\"]", "\"placement\": 2", instance))
                        .getCode())
                .isEqualTo("RESULT_CONFLICT");
    }

    @ParameterizedTest
    @CsvSource(
            quoteCharacter = '`',
            value = {
                "`\"placement\": 2, \"score\": 5`, `\"placement\": 2`",
                "`\"placement\": 1, \"score\": 6`, `\"placement\": 2`",
                "`\"placement\": 1`, `\"placement\": 2`",
                "`\"placement\": 1, \"score\": 5`, `\"placement\": 2, \"score\": 0`",
                "`\"placement\": 1, \"score\": 5`, `\"placement\": 2, \"finished\": false`",
                "`\"placement\": 1, \"score\": 5, \"achievements\": [\"lucky\"]`, `\"placement\": 2`"
            })
    void aDifferentResultIsAConflict(String hostResult, String otherResult) {
        var lobby = createReadyLobby(mia, jonas);
        var instance = connectInstance(startRunningGame(mia, lobby));
        instance.submitResult(createResult("\"placement\": 1, \"score\": 5", "\"placement\": 2", instance));
        var lobbyBefore = getLobby(mia, lobby);

        for (var result : new String[] {
            createResult(hostResult, otherResult, instance), "{\"outcome\": \"ABORTED\", \"reason\": \"Changed\"}"
        }) {
            assertThat(instance.submitResult(result).getCode()).isEqualTo("RESULT_CONFLICT");
        }

        assertThat(getLobby(mia, lobby)).isEqualTo(lobbyBefore);
    }

    @Test
    void theResultNeedsEveryParticipantExactlyOnce() {
        var lobby = createReadyLobby(mia, jonas);
        var instance = connectInstance(startRunningGame(mia, lobby));
        var host = "{\"playerId\": \"" + instance.findHostPlayerId() + "\", \"placement\": 1}";
        var other = "{\"playerId\": \"" + instance.findOtherPlayerId() + "\", \"placement\": 2}";
        var stranger = "{\"playerId\": \"p_stranger\", \"placement\": 3}";

        for (var players : new String[] {
            host, host + "," + host, host + "," + other + "," + other, host + "," + other + "," + stranger
        }) {
            assertRefused(
                    instance, "{\"outcome\": \"COMPLETED\", \"players\": [" + players + "]}", 422, "RESULT_INVALID");
        }

        assertThat(instance.submitResult(host + other).getCode()).isEqualTo("REQUEST_INVALID");
        assertThat(getSession(mia, lobby).path("status").asString()).isEqualTo("RUNNING");
    }

    @Test
    void aGameAbortsWithATextForThePlayers() {
        var lobby = createReadyLobby(mia, jonas);
        var instance = connectInstance(startRunningGame(mia, lobby));
        var result = "{\"outcome\": \"ABORTED\", \"reason\": \"Not enough players joined\"}";

        assertThat(instance.submitResult(result).status()).isEqualTo(200);
        assertThat(instance.submitResult(result).status()).as("again").isEqualTo(200);

        var session = getSession(jonas, lobby);
        assertThat(session.path("status").asString()).isEqualTo("ABORTED");
        assertThat(session.path("endReason").asString()).isEqualTo("ABORTED_BY_GAME");
        assertThat(session.path("abortReason").asString()).isEqualTo("Not enough players joined");
        assertThat(session.path("results")).isEmpty();
        for (var otherResult :
                new String[] {createResult(instance), "{\"outcome\": \"ABORTED\", \"reason\": \"Something else\"}"}) {
            assertThat(instance.submitResult(otherResult).getCode()).isEqualTo("RESULT_CONFLICT");
        }
    }

    /** The contract allows these characters, but nobody can see them, and PostgreSQL does not even store all of them. */
    @Test
    void invisibleCharactersInTheTextAreRemoved() {
        var lobby = createReadyLobby(mia, jonas);
        var instance = connectInstance(startRunningGame(mia, lobby));
        var result = "{\"outcome\": \"ABORTED\", \"reason\": \"Too\\u0000 few\\n\\u202Eplayers\\uD800 🎲\"}";

        assertThat(instance.submitResult(result).status()).isEqualTo(200);
        assertThat(instance.submitResult(result).status()).as("again").isEqualTo(200);

        assertThat(getSession(mia, lobby).path("abortReason").asString()).isEqualTo("Too few players 🎲");
    }

    /** The hub notices a moment later than the game that it is ready. */
    @Test
    void aGameCanAbortButNotCompleteBeforeTheHubNoticedThatItIsReady() {
        var lobby = createReadyLobby(mia, jonas);
        var instance = connectInstance(startGame(mia, lobby));

        assertThat(instance.submitResult(createResult(instance)).status())
                .as("the guide tells games to try again")
                .isEqualTo(503);
        assertThat(getSession(mia, lobby).path("status").asString()).isEqualTo("STARTING");

        assertThat(instance.submitResult("{\"outcome\": \"ABORTED\", \"reason\": \"No questions\"}")
                        .status())
                .isEqualTo(200);
        assertThat(getSession(mia, lobby).path("endReason").asString()).isEqualTo("ABORTED_BY_GAME");
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "",
                "null",
                "[]",
                "{}",
                "no json",
                "{\"outcome\": \"WON\"}",
                "{\"outcome\": 1}",
                "{\"outcome\": \"COMPLETED\"}",
                "{\"outcome\": \"COMPLETED\", \"players\": []}",
                "{\"outcome\": \"COMPLETED\", \"players\": {}}",
                "{\"outcome\": \"COMPLETED\", \"players\": [null]}",
                "{\"outcome\": \"COMPLETED\", \"players\": [{\"playerId\": \"p\"}]}",
                "{\"outcome\": \"COMPLETED\", \"players\": [{\"playerId\": \"p\", \"placement\": 0}]}",
                "{\"outcome\": \"COMPLETED\", \"players\": [{\"playerId\": \"p\", \"placement\": \"1\"}]}",
                "{\"outcome\": \"COMPLETED\", \"players\": [{\"playerId\": \"p\", \"placement\": 1.5}]}",
                "{\"outcome\": \"COMPLETED\", \"players\": [{\"playerId\": \"p\", \"placement\": 3000000000}]}",
                "{\"outcome\": \"COMPLETED\", \"players\": [{\"playerId\": \"p\", \"placement\": 1e400}]}",
                "{\"outcome\": \"COMPLETED\", \"players\": [{\"playerId\": \"\", \"placement\": 1}]}",
                "{\"outcome\": \"COMPLETED\", \"players\": [{\"playerId\": \"p\", \"placement\": 1, \"score\": null}]}",
                "{\"outcome\": \"COMPLETED\", \"players\": [{\"playerId\": \"p\", \"placement\": 1, \"score\": 1e16}]}",
                "{\"outcome\": \"COMPLETED\", \"players\": [{\"playerId\": \"p\", \"placement\": 1, \"team\": 1}]}",
                "{\"outcome\": \"COMPLETED\", \"players\": [{\"playerId\": \"p\", \"placement\": 1}], \"rounds\": 3}",
                "{\"outcome\": \"COMPLETED\", \"players\": [{\"playerId\": \"p\", \"placement\": 1, \"achievements\": \"a\"}]}",
                "{\"outcome\": \"COMPLETED\", \"players\": [{\"playerId\": \"p\", \"placement\": 1, \"achievements\": [\"a\", \"a\"]}]}",
                "{\"outcome\": \"ABORTED\"}",
                "{\"outcome\": \"ABORTED\", \"reason\": \"\"}",
                "{\"outcome\": \"ABORTED\", \"reason\": \" \"}",
                "{\"outcome\": \"ABORTED\", \"reason\": \"x\", \"players\": []}"
            })
    void aResultThatDoesNotMatchTheContractIsRefused(String result) {
        var lobby = createReadyLobby(mia, jonas);
        var instance = connectInstance(startRunningGame(mia, lobby));

        assertRefused(instance, result, 400, "REQUEST_INVALID");

        assertThat(getSession(mia, lobby).path("status").asString()).isEqualTo("RUNNING");
    }

    @Test
    void aRefusedRequestSaysWhatIsWrong() {
        var instance = connectInstance(startRunningGame());

        var answer = instance.submitResult("{\"outcome\": \"COMPLETED\", \"players\": ["
                + "{\"playerId\": \"p\", \"placement\": 0}, {\"playerId\": \"q\", \"placement\": 1, \"team\": 1}]}");

        assertThat(answer.parseJson().path("detail").asString())
                .contains("players[0].placement: ")
                .contains("players[1]: ")
                .contains("team");
    }

    @Test
    void aCodeInAWrongRequestIsRefused() {
        var sessionId = startRunningGame();
        var instance = connectInstance(sessionId);
        var code = requestCode(jonas, sessionId);

        for (var request : new String[] {
            "{\"ticket\": \"" + code + "\", \"player\": 1}",
            "{\"code\": \"" + code + "\"}",
            "{\"ticket\": \"\"}",
            "{\"ticket\": \"" + "x".repeat(513) + "\"}",
            "{\"ticket\": \"" + code + "\""
        }) {
            var answer = instance.call("POST /tickets/redeem", request);
            assertThat(answer.getCode()).as(request).isEqualTo("REQUEST_INVALID");
            assertThat(answer.body()).as("codes do not appear anywhere else").doesNotContain(code);
        }
        for (var contentType : new String[] {null, "text/plain", "application/x-www-form-urlencoded", "nonsense"}) {
            assertThat(instance.call("POST /tickets/redeem", "{\"ticket\": \"" + code + "\"}", contentType)
                            .getCode())
                    .as(contentType)
                    .isEqualTo("REQUEST_INVALID");
        }

        assertThat(instance.call(
                                "POST /tickets/redeem",
                                "{\"ticket\": \"" + code + "\"}",
                                "application/json; charset=utf-8")
                        .status())
                .as("the attempts did not use it up")
                .isEqualTo(200);
    }

    @Test
    void aRequestHasAMaximumSize() {
        var instance = connectInstance(startRunningGame());
        var result = createResult(instance);
        var spaces = " ".repeat(256 * 1024 - result.length());

        assertRefused(instance, result + spaces + " ", 400, "REQUEST_INVALID");
        assertThat(instance.submitResult(result + spaces).status()).isEqualTo(200);
    }
}
