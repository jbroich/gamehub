package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

class CancelTest extends SessionTest {

    private static void assertCancelled(Browser member, JsonNode lobby, String endReason) {
        var changedLobby = getLobby(member, lobby);
        assertThat(changedLobby.path("status").asString()).isEqualTo("OPEN");
        assertThat(changedLobby.path("session").path("status").asString()).isEqualTo("ABORTED");
        assertThat(changedLobby.path("session").path("endReason").asString()).isEqualTo(endReason);
        assertThat(changedLobby.path("session").path("results")).isEmpty();
    }

    @Test
    void theHostCancelsWhileTheGameIsStarting() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startGame(mia, lobby);

        assertThat(requestCancel(mia, sessionId).status()).isEqualTo(204);

        assertCancelled(jonas, lobby, "CANCELLED_BY_HOST");
        markRunning(sessionId);
        assertThat(getSession(mia, lobby).path("status").asString())
                .as("an instance that gets ready afterwards changes nothing")
                .isEqualTo("ABORTED");
    }

    @Test
    void theHostCancelsARunningGame() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        var code = requestCode(jonas, sessionId);
        var instance = connectInstance(sessionId);
        var result = createResult(instance);

        assertThat(requestCancel(mia, sessionId).status()).isEqualTo(204);

        assertCancelled(jonas, lobby, "CANCELLED_BY_HOST");
        assertThat(instance.sendHeartbeat().parseJson().path("action").asString())
                .isEqualTo("SHUTDOWN");
        assertThat(instance.submitResult(result).getCode()).isEqualTo("SESSION_ENDED");
        assertThat(instance.redeem(code).getCode()).isEqualTo("SESSION_ENDED");
        assertThat(requestEntry(jonas, sessionId).getCode()).isEqualTo("SESSION_NOT_RUNNING");
    }

    @Test
    void cancellingAgainChangesNothing() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        requestCancel(mia, sessionId);
        var lobbyBefore = getLobby(mia, lobby);

        assertThat(requestCancel(mia, sessionId).status()).isEqualTo(204);

        assertThat(getLobby(mia, lobby)).isEqualTo(lobbyBefore);
    }

    @Test
    void cancellingTooLateKeepsTheResult() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        var instance = connectInstance(sessionId);
        assertThat(instance.submitResult(createResult(instance)).status()).isEqualTo(200);

        assertThat(requestCancel(mia, sessionId).status()).isEqualTo(204);

        assertThat(getSession(mia, lobby).path("status").asString()).isEqualTo("COMPLETED");
    }

    @Test
    void theCurrentHostDecidesAndNotTheOneWhoStarted() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        handOverHost(mia, lobby, getOwnUserId(getLobby(jonas, lobby)));

        var answer = requestCancel(mia, sessionId);
        assertThat(answer.status()).isEqualTo(403);
        assertThat(answer.getCode()).isEqualTo("NOT_THE_HOST");

        assertThat(requestCancel(jonas, sessionId).status()).isEqualTo(204);
        assertCancelled(mia, lobby, "CANCELLED_BY_HOST");
    }

    @Test
    void anAdminCancelsInAnEmergency() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);

        assertThat(requestCancel(admin, sessionId).status()).isEqualTo(204);

        assertCancelled(jonas, lobby, "CANCELLED_BY_ADMIN");
    }

    @Test
    void anAdminCancelsEvenIfTheLobbyIsClosed() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        leaveLobby(mia, lobby);
        leaveLobby(jonas, lobby);

        assertThat(requestCancel(mia, sessionId).getCode())
                .as("nobody is host anymore")
                .isEqualTo("SESSION_NOT_FOUND");
        assertThat(requestCancel(admin, sessionId).status()).isEqualTo(204);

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
    void strangersDoNotEvenLearnThatASessionExists() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        var stranger = registerPlayer("stranger");
        createLobby(stranger, slug);

        for (var requestedSession : List.of(sessionId, UUID.randomUUID().toString())) {
            for (var answer :
                    List.of(requestCancel(stranger, requestedSession), requestEntry(stranger, requestedSession))) {
                assertThat(answer.status()).isEqualTo(404);
                assertThat(answer.getCode()).isEqualTo("SESSION_NOT_FOUND");
            }
            assertThat(requestCancel(openBrowser(), requestedSession).getCode()).isEqualTo("CSRF_TOKEN_INVALID");
            assertThat(requestEntry(openBrowser(), requestedSession).getCode()).isEqualTo("CSRF_TOKEN_INVALID");
        }
        assertThat(getSession(mia, lobby).path("status").asString()).isEqualTo("RUNNING");
    }
}
