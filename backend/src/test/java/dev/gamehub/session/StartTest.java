package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeFactory;

class StartTest extends SessionTest {

    private static void assertRefused(Browser player, JsonNode lobby, int status, String code) {
        var answer = requestStart(player, lobby);
        assertThat(answer.status()).as(answer.body()).isEqualTo(status);
        assertThat(answer.getCode()).isEqualTo(code);
    }

    @Test
    void theHostStartsTheGameForEveryone() {
        var lobby = createReadyLobby(mia, jonas);
        assertThat(lobby.has("session")).as("nothing was played yet").isFalse();
        var revisionBefore = getLobby(mia, lobby).path("revision").asLong();

        var answer = requestStart(mia, lobby);

        assertThat(answer.status()).isEqualTo(202);
        assertThat(answer.parseJson().path("status").asString()).isEqualTo("STARTING");
        var lobbyInGame = getLobby(jonas, lobby);
        assertThat(lobbyInGame.path("status").asString()).isEqualTo("IN_GAME");
        assertThat(lobbyInGame.path("revision").asLong()).isGreaterThan(revisionBefore);
        var session = lobbyInGame.path("session");
        assertThat(getId(session)).isEqualTo(getId(answer.parseJson()));
        assertThat(session.path("status").asString()).isEqualTo("STARTING");
        assertThat(session.path("results")).isEmpty();
        assertThat(session.has("endReason")).isFalse();
    }

    @Test
    void everyoneLearnsThatTheGameIsReady() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startGame(mia, lobby);
        var revisionBefore = getLobby(jonas, lobby).path("revision").asLong();

        markRunning(sessionId);
        markRunning(sessionId);

        var lobbyInGame = getLobby(jonas, lobby);
        assertThat(lobbyInGame.path("session").path("status").asString()).isEqualTo("RUNNING");
        assertThat(lobbyInGame.path("revision").asLong())
                .as("browsers have to notice it, but only once")
                .isEqualTo(revisionBefore + 1);
    }

    @Test
    void aSecondStartReturnsTheSameSession() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startGame(mia, lobby);

        assertThat(startGame(mia, lobby)).isEqualTo(sessionId);
        markRunning(sessionId);

        var answer = requestStart(mia, lobby);
        assertThat(answer.status()).isEqualTo(202);
        assertThat(getId(answer.parseJson())).isEqualTo(sessionId);
        assertThat(answer.parseJson().path("status").asString()).isEqualTo("RUNNING");
    }

    @Test
    void everyoneHasToBeReady() {
        var lobby = createReadyLobby(mia, jonas);
        var lea = registerPlayer("lea");
        joinLobby(lea, lobby);
        assertThat(setReady(lea, lobby, false).status()).isEqualTo(204);

        var answer = requestStart(mia, lobby);

        assertThat(answer.status()).isEqualTo(409);
        assertThat(answer.getCode()).isEqualTo("LOBBY_NOT_READY");
        assertThat(answer.parseJson().path("detail").asString()).isEqualTo("1 of 3 players are not ready.");
        var unchangedLobby = getLobby(mia, lobby);
        assertThat(unchangedLobby.path("status").asString()).isEqualTo("OPEN");
        assertThat(unchangedLobby.has("session")).isFalse();
    }

    @Test
    void theNumberOfPlayersHasToFitTheActiveVersion() {
        var lobby = createLobby(mia, publishGame(3));
        assertRefused(mia, lobby, 409, "TOO_FEW_PLAYERS");

        for (var player : List.of(jonas, registerPlayer("lea"))) {
            joinLobby(player, lobby);
            setReady(player, lobby, true);
        }
        approveVersion("1.1.0", 2);
        assertRefused(mia, lobby, 409, "TOO_MANY_PLAYERS");

        approveVersion("1.2.0", 3);
        startGame(mia, lobby);
    }

    @Test
    void aGameThatCannotBePlayedDoesNotStart() {
        var lobby = createReadyLobby(mia, jonas);

        setGameStatus("DISABLED");
        assertRefused(mia, lobby, 409, "GAME_NOT_PLAYABLE");
        setGameStatus("ACTIVE");
        withdrawAsDeveloper("1.0.0");
        assertRefused(mia, lobby, 409, "GAME_NOT_PLAYABLE");

        assertThat(getLobby(mia, lobby).path("status").asString()).isEqualTo("OPEN");
    }

    @Test
    void onlyTheHostStartsTheGame() {
        var lobby = createReadyLobby(mia, jonas);

        assertRefused(jonas, lobby, 403, "NOT_THE_HOST");
        assertRefused(registerPlayer("stranger"), lobby, 404, "LOBBY_NOT_FOUND");
        assertRefused(openBrowser(), lobby, 403, "CSRF_TOKEN_INVALID");
        var unknownLobby = JsonNodeFactory.instance
                .objectNode()
                .put("id", UUID.randomUUID().toString());
        assertRefused(mia, unknownLobby, 404, "LOBBY_NOT_FOUND");

        assertThat(getLobby(mia, lobby).path("status").asString()).isEqualTo("OPEN");
    }

    /** Developers learn the latest end from the Game API before their game is ready. */
    @Test
    void theLatestEndIsFixedAtTheStart() {
        var start = clock.instant();
        var sessionId = startGame(mia, createReadyLobby(mia, jonas));
        var instance = connectInstance(sessionId);

        var endsAt =
                Instant.parse(instance.getSession().parseJson().path("endsAt").asString());

        // 180 seconds for the start and 60 minutes from the manifest.
        assertThat(endsAt).isBetween(start.plusSeconds(3780), clock.instant().plusSeconds(3780));
        clock.advance(Duration.ofSeconds(30));
        markRunning(sessionId);
        assertThat(instance.getSession().parseJson().path("endsAt").asString()).isEqualTo(endsAt.toString());
    }

    @Test
    void aRunningSessionKeepsItsVersion() {
        var sessionId = startRunningGame();

        approveVersion("1.1.0", 4);
        withdrawAsDeveloper("1.0.0");
        setGameStatus("DISABLED");

        var session = connectInstance(sessionId).getSession().parseJson();
        assertThat(session.path("gameId").asString()).isEqualTo(slug);
        assertThat(session.path("gameVersion").asString()).isEqualTo("1.0.0");
    }

    @Test
    void whoeverJoinsLaterDoesNotTakePart() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        var lea = registerPlayer("lea");

        assertThat(joinLobby(lea, lobby).path("session").path("id").asString())
                .as("but sees that a game is running")
                .isEqualTo(sessionId);

        assertThat(connectInstance(sessionId).getSession().parseJson().path("players"))
                .hasSize(2);
        assertThat(requestEntry(lea, sessionId).getCode()).isEqualTo("SESSION_NOT_FOUND");
    }

    /** The clock of a server can be set back. */
    @Test
    void theActiveSessionCountsEvenIfAnEarlierOneLooksNewer() {
        var lobby = createReadyLobby(mia, jonas);
        var earlierSessionId = startGame(mia, lobby);
        requestCancel(mia, earlierSessionId);
        jdbc.sql("update session.game_session set created_at = created_at + interval '1 hour' where id = :sessionId")
                .param("sessionId", UUID.fromString(earlierSessionId))
                .update();
        setReady(jonas, lobby, true);

        var activeSessionId = startGame(mia, lobby);

        assertThat(getId(getSession(jonas, lobby))).isEqualTo(activeSessionId);
        assertThat(startGame(mia, lobby)).as("a repeated start").isEqualTo(activeSessionId);
    }
}
