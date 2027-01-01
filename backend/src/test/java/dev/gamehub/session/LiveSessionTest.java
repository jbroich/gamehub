package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import dev.gamehub.support.Browser;
import dev.gamehub.support.WebSocketConnection;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The open pages of a lobby follow its game without asking. */
class LiveSessionTest extends SessionTest {

    private static void awaitLobby(List<WebSocketConnection> pages, String lobbyStatus, String sessionStatus) {
        for (var page : pages) {
            await().atMost(Duration.ofSeconds(1))
                    .pollInterval(Duration.ofMillis(20))
                    .untilAsserted(() -> {
                        var lobby = page.getLatestMessage();
                        assertThat(lobby.path("status").asString()).isEqualTo(lobbyStatus);
                        assertThat(lobby.path("session").path("status").asString())
                                .isEqualTo(sessionStatus);
                    });
        }
    }

    @Test
    void everyoneSeesTheStartTheGameAndItsResult() {
        var lobby = createReadyLobby(mia, jonas);
        var pages = List.of(
                mia.openWebSocket("/ws/lobbies/" + getId(lobby), Browser.HUB),
                jonas.openWebSocket("/ws/lobbies/" + getId(lobby), Browser.HUB));
        awaitLobby(pages, "OPEN", "");

        var sessionId = startGame(mia, lobby);
        awaitLobby(pages, "IN_GAME", "STARTING");

        markRunning(sessionId);
        awaitLobby(pages, "IN_GAME", "RUNNING");

        requestCode(jonas, sessionId);
        var instance = connectInstance(sessionId);
        assertThat(instance.submitResult(createResult(instance)).status()).isEqualTo(200);
        awaitLobby(pages, "OPEN", "COMPLETED");
        for (var page : pages) {
            var latestLobby = page.getLatestMessage();
            assertThat(latestLobby.path("session").path("results")).hasSize(2);
            assertThat(latestLobby.path("members").get(1).path("ready").asBoolean(true))
                    .as("everyone has to get ready again")
                    .isFalse();
            assertThat(page.getMessages())
                    .as("codes never go through the lobby")
                    .noneMatch(message -> message.toString().contains("gamehub_ticket"));
        }
    }

    @Test
    void friendsSeeWhoIsInAGame() {
        var lobby = createReadyLobby(mia, jonas);
        var members = getLobby(mia, lobby).path("members");
        var userIdOfMia = members.path(0).path("userId").asString();
        var userIdOfJonas = members.path(1).path("userId").asString();
        mia.callApi("PUT", "/api/v1/me/friends/" + userIdOfJonas, null);
        jonas.callApi("PUT", "/api/v1/me/friends/" + userIdOfMia, null);
        var pageOfMia = mia.openWebSocket("/ws/me", Browser.HUB);
        awaitPresenceOfFriend(pageOfMia, "OFFLINE");

        var sessionId = startRunningGame(mia, lobby);
        awaitPresenceOfFriend(pageOfMia, "IN_GAME");

        requestCancel(mia, sessionId);
        awaitPresenceOfFriend(pageOfMia, "OFFLINE");
        pageOfMia.close();
        mia.callApi("DELETE", "/api/v1/me/friends/" + userIdOfJonas, null);
    }

    private static void awaitPresenceOfFriend(WebSocketConnection page, String presence) {
        await().untilAsserted(() -> {
            assertThat(page.getMessages()).isNotEmpty();
            assertThat(page.getLatestMessage()
                            .path("friends")
                            .path("friends")
                            .path(0)
                            .path("presence")
                            .asString())
                    .isEqualTo(presence);
        });
    }

    @Test
    void everyoneSeesACancellation() {
        var lobby = createReadyLobby(mia, jonas);
        var pages = List.of(jonas.openWebSocket("/ws/lobbies/" + getId(lobby), Browser.HUB));
        var sessionId = startRunningGame(mia, lobby);
        awaitLobby(pages, "IN_GAME", "RUNNING");

        assertThat(requestCancel(mia, sessionId).status()).isEqualTo(204);

        awaitLobby(pages, "OPEN", "ABORTED");
        assertThat(pages.getFirst()
                        .getLatestMessage()
                        .path("session")
                        .path("endReason")
                        .asString())
                .isEqualTo("CANCELLED_BY_HOST");
    }
}
