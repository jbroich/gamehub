package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.Browser.Page;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** How players get into a game with a one-time code. */
class EntryTest extends SessionTest {

    private static void assertRefused(Page answer) {
        assertThat(answer.status()).isEqualTo(422);
        assertThat(answer.getCode()).isEqualTo("TICKET_INVALID");
    }

    private static void assertNoCode(Browser player, String sessionId, int status, String code) {
        var answer = requestEntry(player, sessionId);
        assertThat(answer.status()).as(answer.body()).isEqualTo(status);
        assertThat(answer.getCode()).isEqualTo(code);
    }

    private int countStoredCodes(String sessionId) {
        return jdbc.sql("select count(*) from session.join_ticket where session_id = :sessionId")
                .param("sessionId", UUID.fromString(sessionId))
                .query(Integer.class)
                .single();
    }

    @Test
    void theAddressLeadsIntoTheInstanceWithACode() {
        var sessionId = startRunningGame();

        var answer = requestEntry(jonas, sessionId);

        assertThat(answer.status()).isEqualTo(200);
        // 256 bits need 43 characters.
        assertThat(answer.parseJson().path("address").asString())
                .matches("http://gs-" + sessionId.replace("-", "")
                        + "\\.play\\.localhost:8088/#gamehub_ticket=[A-Za-z0-9_-]{43}");
        assertThat(answer.response().headers().firstValue("Cache-Control"))
                .hasValueSatisfying(cacheControl -> assertThat(cacheControl).contains("no-store"));
    }

    @Test
    void theCodeTellsTheGameWhoComes() {
        var sessionId = startRunningGame();
        var instance = connectInstance(sessionId);

        var miaInGame = instance.redeem(requestCode(mia, sessionId)).parseJson();
        var jonasInGame = instance.redeem(requestCode(jonas, sessionId)).parseJson();

        assertThat(miaInGame.path("displayName").asString()).startsWith("mia-");
        assertThat(miaInGame.path("host").asBoolean()).isTrue();
        assertThat(jonasInGame.path("displayName").asString()).startsWith("jonas-");
        assertThat(jonasInGame.path("host").asBoolean(true)).isFalse();
        assertThat(instance.getSession().parseJson().path("players"))
                .as("the same players as in the session")
                .containsExactlyInAnyOrder(miaInGame, jonasInGame);
    }

    @Test
    void whoeverComesBackIsTheSamePlayer() {
        var sessionId = startRunningGame();
        var instance = connectInstance(sessionId);

        var firstEntry = instance.redeem(requestCode(jonas, sessionId)).parseJson();
        var secondEntry = instance.redeem(requestCode(jonas, sessionId)).parseJson();

        assertThat(secondEntry).isEqualTo(firstEntry);
    }

    @Test
    void aCodeWorksOnce() {
        var sessionId = startRunningGame();
        var instance = connectInstance(sessionId);
        var code = requestCode(jonas, sessionId);

        assertThat(instance.redeem(code).status()).isEqualTo(200);

        assertRefused(instance.redeem(code));
    }

    @Test
    void aCodeWorksForAMinute() {
        var sessionId = startRunningGame();
        var instance = connectInstance(sessionId);
        var miasCode = requestCode(mia, sessionId);
        clock.advance(Duration.ofSeconds(50));
        assertThat(instance.redeem(miasCode).status()).isEqualTo(200);

        var jonasCode = requestCode(jonas, sessionId);
        clock.advance(Duration.ofSeconds(61));

        assertRefused(instance.redeem(jonasCode));
    }

    @Test
    void aCodeOnlyWorksInItsOwnSession() {
        var sessionId = startRunningGame();
        var lea = registerPlayer("lea");
        var otherSessionId = startRunningGame(lea, createReadyLobby(lea, registerPlayer("ben")));
        var code = requestCode(jonas, sessionId);

        assertRefused(connectInstance(otherSessionId).redeem(code));

        assertThat(connectInstance(sessionId).redeem(code).status())
                .as("the attempt did not use it up")
                .isEqualTo(200);
    }

    @Test
    void madeUpCodesAreRefusedInTheSameWay() {
        var sessionId = startRunningGame();
        var instance = connectInstance(sessionId);
        var usedCode = requestCode(jonas, sessionId);
        instance.redeem(usedCode);

        for (var code : new String[] {"made-up", "\u0000", "ü".repeat(512), usedCode.toLowerCase()}) {
            assertRefused(instance.redeem(code));
        }
        assertThat(instance.redeem("made-up").body())
                .isEqualTo(instance.redeem(usedCode).body());
    }

    @Test
    void onlyTheLatestCodeOfAPlayerWorks() {
        var sessionId = startRunningGame();
        var instance = connectInstance(sessionId);
        var firstCode = requestCode(jonas, sessionId);
        var miasCode = requestCode(mia, sessionId);

        var secondCode = requestCode(jonas, sessionId);

        assertRefused(instance.redeem(firstCode));
        assertThat(instance.redeem(secondCode).status()).isEqualTo(200);
        assertThat(instance.redeem(miasCode).status()).isEqualTo(200);
        assertThat(countStoredCodes(sessionId)).as("old codes are removed").isEqualTo(2);
    }

    @Test
    void theHubDoesNotStoreTheCodeItself() {
        var sessionId = startRunningGame();
        var code = requestCode(jonas, sessionId);

        var storedCode = jdbc.sql("select join_ticket::text from session.join_ticket where session_id = :sessionId")
                .param("sessionId", UUID.fromString(sessionId))
                .query(String.class)
                .single();

        assertThat(storedCode).doesNotContain(code);
    }

    @Test
    void thereAreOnlyCodesWhileTheGameIsRunning() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startGame(mia, lobby);
        assertNoCode(jonas, sessionId, 409, "SESSION_NOT_RUNNING");

        markRunning(sessionId);
        requestCode(jonas, sessionId);
        requestCancel(mia, sessionId);

        assertNoCode(jonas, sessionId, 409, "SESSION_NOT_RUNNING");
        assertThat(countStoredCodes(sessionId)).as("nothing has to be kept").isZero();
    }

    @Test
    void whoeverLeavesTheLobbyCanStillFinishTheGame() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        var instance = connectInstance(sessionId);

        leaveLobby(jonas, lobby);

        assertThat(instance.redeem(requestCode(jonas, sessionId)).status()).isEqualTo(200);
        assertThat(instance.submitResult(createResult(instance)).status()).isEqualTo(200);
        assertThat(getSession(mia, lobby).path("results")).hasSize(2);
    }

    @Test
    void whoeverIsRemovedCannotEnterAnymore() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        var instance = connectInstance(sessionId);
        var jonasUserId = getOwnUserId(getLobby(jonas, lobby));
        var code = requestCode(jonas, sessionId);
        var miasCode = requestCode(mia, sessionId);

        assertThat(removeMember(mia, lobby, jonasUserId).status()).isEqualTo(204);

        assertRefused(instance.redeem(code));
        assertNoCode(jonas, sessionId, 403, "REMOVED_FROM_LOBBY");
        assertThat(instance.redeem(miasCode).status()).isEqualTo(200);
        assertThat(instance.submitResult(createResult(instance)).status()).isEqualTo(200);
        assertThat(getSession(mia, lobby)
                        .path("results")
                        .valueStream()
                        .map(result -> result.path("userId").asString()))
                .as("but stays in the result")
                .contains(jonasUserId);
    }

    @Test
    void aRemovalThatIsRefusedChangesNothing() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        var code = requestCode(mia, sessionId);

        assertThat(removeMember(jonas, lobby, getOwnUserId(lobby)).getCode()).isEqualTo("NOT_THE_HOST");
        leaveLobby(jonas, lobby);
        assertThat(removeMember(mia, lobby, UUID.randomUUID().toString()).getCode())
                .isEqualTo("MEMBER_NOT_FOUND");

        assertThat(connectInstance(sessionId).redeem(code).status()).isEqualTo(200);
        requestCode(jonas, sessionId);
    }

    /** The page only leads those into the game who take part in it. */
    @Test
    void theLobbyShowsWhoCanEnter() {
        var lobby = createReadyLobby(mia, jonas);
        assertThat(readParticipations(lobby)).containsExactly("NONE", "NONE");

        var sessionId = startRunningGame(mia, lobby);
        joinLobby(registerPlayer("lea"), lobby);
        assertThat(readParticipations(lobby)).containsExactly("NOT_ENTERED", "NOT_ENTERED", "NONE");

        connectInstance(sessionId).redeem(requestCode(jonas, sessionId));
        assertThat(readParticipations(lobby)).containsExactly("NOT_ENTERED", "ENTERED", "NONE");

        requestCancel(mia, sessionId);
        assertThat(readParticipations(lobby)).containsExactly("NONE", "NONE", "NONE");
    }

    /** Of the members in the order they joined. */
    private List<String> readParticipations(JsonNode lobby) {
        return getLobby(mia, lobby)
                .path("members")
                .valueStream()
                .map(member -> member.path("participation").asString())
                .toList();
    }
}
