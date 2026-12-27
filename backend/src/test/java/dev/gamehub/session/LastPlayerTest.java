package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Without anybody in the lobby, nobody could cancel the game anymore, and it would keep its place on the server. */
class LastPlayerTest extends SessionTest {

    private JsonNode lobby;
    private String sessionId;

    @BeforeEach
    void startGame() {
        lobby = createReadyLobby(mia, jonas);
        sessionId = startRunningGame(mia, lobby);
    }

    private String findEnd() {
        return jdbc.sql("select status || ' ' || coalesce(end_reason, '') from session.game_session where id = :id")
                .param("id", UUID.fromString(sessionId))
                .query(String.class)
                .single()
                .strip();
    }

    @Test
    void theGameEndsWhenTheLastPlayerLeavesTheLobby() {
        leaveLobby(mia, lobby);
        assertThat(findEnd()).as("Jonas is still here").isEqualTo("RUNNING");

        assertThat(leaveLobby(jonas, lobby).status()).isEqualTo(204);

        assertThat(findEnd()).isEqualTo("ABORTED CANCELLED_BY_HOST");
        assertThat(connectInstance(sessionId)
                        .sendHeartbeat()
                        .parseJson()
                        .path("action")
                        .asString())
                .isEqualTo("SHUTDOWN");
        assertThat(requestToJoin(mia, getInviteCode(lobby), false).getCode())
                .as("the lobby stays closed")
                .isEqualTo("INVITE_CODE_INVALID");
    }

    @Test
    void theGameEndsWhileItIsStarting() {
        requestCancel(mia, sessionId);
        setReady(jonas, lobby, true);
        sessionId = startGame(mia, lobby);
        leaveLobby(jonas, lobby);

        leaveLobby(mia, lobby);

        assertThat(findEnd()).isEqualTo("ABORTED CANCELLED_BY_HOST");
    }

    @Test
    void creatingAnotherLobbyIsLeavingToo() {
        leaveLobby(jonas, lobby);

        assertThat(requestLobby(mia, slug, true).status()).isEqualTo(201);

        assertThat(findEnd()).isEqualTo("ABORTED CANCELLED_BY_HOST");
    }

    @Test
    void joiningAnotherLobbyIsLeavingToo() {
        var otherLobby = createLobby(registerPlayer("lea"), slug);
        leaveLobby(jonas, lobby);

        assertThat(requestToJoin(mia, getInviteCode(otherLobby), false).getCode())
                .isEqualTo("ALREADY_IN_LOBBY");
        assertThat(findEnd()).as("only asked so far").isEqualTo("RUNNING");
        assertThat(requestToJoin(mia, getInviteCode(otherLobby), true).status()).isEqualTo(200);

        assertThat(findEnd()).isEqualTo("ABORTED CANCELLED_BY_HOST");
    }

    /** Lea came after the start and does not take part. */
    @Test
    void deletingTheAccountIsLeavingToo() {
        var lea = registerPlayer("lea");
        joinLobby(lea, lobby);
        leaveLobby(mia, lobby);
        leaveLobby(jonas, lobby);
        assertThat(findEnd()).isEqualTo("RUNNING");

        assertThat(lea.callApi("DELETE", "/api/v1/me", null).status()).isEqualTo(204);

        assertThat(findEnd()).isEqualTo("ABORTED CANCELLED_BY_HOST");
    }

    @Test
    void aFinishedGameKeepsItsResult() {
        var instance = connectInstance(sessionId);
        instance.submitResult(createResult(instance));

        leaveLobby(mia, lobby);
        leaveLobby(jonas, lobby);

        assertThat(findEnd()).isEqualTo("COMPLETED");
    }

    /** One of them is the last one, whoever it is. Without the right order of locks, they would wait for each other. */
    @Test
    void leavingAtTheSameTimeEndsTheGame() {
        var instance = connectInstance(sessionId);

        var statuses = sendTogether(List.of(
                () -> leaveLobby(mia, lobby), () -> leaveLobby(jonas, lobby), () -> requestCancel(admin, sessionId)));

        assertThat(statuses).containsOnly(204);
        assertThat(findEnd()).startsWith("ABORTED");
        assertThat(instance.sendHeartbeat().parseJson().path("action").asString())
                .isEqualTo("SHUTDOWN");
    }

    private static JsonNode findSession(Browser player, String sessionId) {
        for (var session : player.callApi("/api/v1/admin/sessions").parseJson()) {
            if (getId(session).equals(sessionId)) return session;
        }
        return null;
    }

    @Test
    void adminsSeeWhatIsRunningAndCancelIt() {
        var session = findSession(admin, sessionId);
        assertThat(session.path("gameSlug").asString()).isEqualTo(slug);
        assertThat(session.path("gameName").asString()).isEqualTo("Test Game 1.0.0");
        assertThat(session.path("status").asString()).isEqualTo("RUNNING");
        assertThat(session.path("playerNames").valueStream().map(JsonNode::asString))
                .hasSize(2)
                .anyMatch(name -> name.startsWith("mia"))
                .anyMatch(name -> name.startsWith("jonas"));

        assertThat(requestCancel(admin, sessionId).status()).isEqualTo(204);

        assertThat(findSession(admin, sessionId)).isNull();
        assertThat(findEnd()).isEqualTo("ABORTED CANCELLED_BY_ADMIN");
    }

    @Test
    void onlyAdminsSeeWhatIsRunning() {
        for (var status : Map.of(mia, 403, developer, 403, openBrowser(), 401).entrySet()) {
            assertThat(status.getKey().callApi("/api/v1/admin/sessions").status())
                    .isEqualTo(status.getValue());
        }
    }
}
