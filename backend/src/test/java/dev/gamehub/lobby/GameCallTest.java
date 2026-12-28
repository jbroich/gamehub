package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import dev.gamehub.support.Browser;
import dev.gamehub.support.Browser.Page;
import dev.gamehub.support.WebSocketConnection;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Members of a lobby call others who are online. */
class GameCallTest extends LobbyTest {

    private Browser mia;
    private Browser jonas;
    private String jonasUserId;
    private JsonNode lobby;
    private WebSocketConnection pageOfJonas;

    @BeforeEach
    void miaHasAPrivateLobbyAndJonasIsOnline() {
        mia = registerPlayer("mia");
        jonas = registerPlayer("jonas");
        // The only way for a test to learn the ID.
        var lobbyOfJonas = createLobby(jonas, publishGame(3));
        jonasUserId = getOwnUserId(lobbyOfJonas);
        leaveLobby(jonas, lobbyOfJonas);
        lobby = createLobby(mia, slug);
        mia.callApi("PUT", getPath(lobby) + "/visibility", toJson(Map.of("visibleToAll", false)));
        pageOfJonas = openAnyPage(jonas);
        awaitCalls(pageOfJonas);
    }

    @AfterEach
    void closePages() {
        pageOfJonas.loseConnection();
    }

    private static WebSocketConnection openAnyPage(Browser player) {
        return player.openWebSocket("/ws/me", Browser.HUB);
    }

    /** The names of the games that the page shows, once it has received them. */
    private static void awaitCalls(WebSocketConnection page, String... gameNames) {
        await().atMost(Duration.ofSeconds(3)).untilAsserted(() -> {
            assertThat(page.getMessages()).isNotEmpty();
            assertThat(page.getLatestMessage()
                            .path("calls")
                            .valueStream()
                            .map(call -> call.path("gameName").asString()))
                    .containsExactly(gameNames);
        });
    }

    private Page call(Browser caller, String userId) {
        return caller.callApi("PUT", getPath(lobby) + "/calls/" + userId, null);
    }

    private Page decline(Browser player) {
        return player.callApi("DELETE", "/api/v1/me/calls/" + getId(lobby), null);
    }

    private Page join(Browser player) {
        return player.callApi("POST", getPath(lobby) + "/join", "{}");
    }

    /** Jonas in the list, because players of other tests may be online as well. */
    private Optional<JsonNode> findJonasInList() {
        var answer = mia.callApi(getPath(lobby) + "/callable-players");
        assertThat(answer.status()).as(answer.body()).isEqualTo(200);
        return answer.parseJson()
                .valueStream()
                .filter(player -> player.path("userId").asString().equals(jonasUserId))
                .findFirst();
    }

    @Test
    void aCallAppearsRightAwayAndLeadsIntoAPrivateLobby() {
        assertThat(join(jonas).getCode()).isEqualTo("LOBBY_NOT_PUBLIC");
        assertThat(findJonasInList().orElseThrow().has("call")).isFalse();

        assertThat(call(mia, jonasUserId).status()).isEqualTo(204);

        awaitCalls(pageOfJonas, "Test Game 1.0.0");
        var gameCall = pageOfJonas.getLatestMessage().path("calls").path(0);
        assertThat(gameCall.path("callerName").asString()).startsWith("mia-");
        assertThat(gameCall.path("lobbyId").asString()).isEqualTo(getId(lobby));
        assertThat(jonas.callApi("/api/v1/me/calls").parseJson()).isEqualTo(pageOfJonas.getLatestMessage());
        assertThat(findJonasInList().orElseThrow().path("call").asString()).isEqualTo("WAITING");

        assertThat(join(jonas).status()).isEqualTo(200);

        awaitCalls(pageOfJonas);
        assertThat(findJonasInList()).as("a member now").isEmpty();
    }

    @Test
    void whoeverDeclinesHasPeaceForAWhile() {
        call(mia, jonasUserId);
        awaitCalls(pageOfJonas, "Test Game 1.0.0");
        var otherPage = openAnyPage(jonas);
        awaitCalls(otherPage, "Test Game 1.0.0");

        assertThat(decline(jonas).status()).isEqualTo(204);

        awaitCalls(pageOfJonas);
        awaitCalls(otherPage);
        assertThat(findJonasInList().orElseThrow().path("call").asString()).isEqualTo("DECLINED");
        assertThat(join(jonas).getCode()).isEqualTo("LOBBY_NOT_PUBLIC");

        assertThat(call(mia, jonasUserId).status()).as("changes nothing").isEqualTo(204);
        assertThat(findJonasInList().orElseThrow().path("call").asString()).isEqualTo("DECLINED");

        clock.advance(Duration.ofMinutes(10));
        assertThat(call(mia, jonasUserId).status()).isEqualTo(204);
        awaitCalls(pageOfJonas, "Test Game 1.0.0");
        otherPage.close();
    }

    @Test
    void anOldCallDoesNotLeadAnywhere() {
        call(mia, jonasUserId);
        clock.advance(Duration.ofMinutes(10));

        assertThat(join(jonas).getCode()).isEqualTo("LOBBY_NOT_PUBLIC");
        var newPage = openAnyPage(jonas);
        awaitCalls(newPage);
        newPage.close();
    }

    @Test
    void aCallDisappearsWithItsLobby() {
        call(mia, jonasUserId);
        awaitCalls(pageOfJonas, "Test Game 1.0.0");

        leaveLobby(mia, lobby);

        awaitCalls(pageOfJonas);
    }

    @Test
    void onlyMembersSeeWhoIsOnlineAndCall() {
        var lea = registerPlayer("lea");

        assertThat(lea.callApi(getPath(lobby) + "/callable-players").getCode()).isEqualTo("LOBBY_NOT_FOUND");
        assertThat(call(lea, jonasUserId).getCode()).isEqualTo("LOBBY_NOT_FOUND");

        joinLobby(lea, lobby);
        assertThat(call(lea, jonasUserId).status()).as("not only the host").isEqualTo(204);
        awaitCalls(pageOfJonas, "Test Game 1.0.0");
    }

    @Test
    void whoeverIsNotAvailableCannotBeCalled() {
        assertThat(call(mia, UUID.randomUUID().toString()).getCode()).isEqualTo("PLAYER_NOT_AVAILABLE");
        assertThat(call(mia, getOwnUserId(lobby)).getCode()).as("herself").isEqualTo("PLAYER_NOT_AVAILABLE");

        joinLobby(jonas, lobby);
        removeMember(mia, lobby, jonasUserId);
        assertThat(findJonasInList()).isEmpty();
        assertThat(call(mia, jonasUserId).getCode()).as("removed").isEqualTo("PLAYER_NOT_AVAILABLE");
    }

    @Test
    void aFullLobbyCallsNobody() {
        joinLobby(registerPlayer("lea"), lobby);
        joinLobby(registerPlayer("ben"), lobby);

        assertThat(call(mia, jonasUserId).getCode()).isEqualTo("LOBBY_FULL");
    }

    @Test
    void whoeverClosesAllPagesIsNotOnline() {
        pageOfJonas.close();
        pageOfJonas.awaitCloseCode();
        assertThat(findJonasInList()).as("maybe the page only connects again").isPresent();

        await().untilAsserted(() -> {
            clock.advance(Duration.ofSeconds(6));
            assertThat(findJonasInList()).isEmpty();
        });
    }

    @Test
    void playersCanBeInvisible() {
        assertThat(jonas.callApi("/api/v1/me/online-visibility").body()).isEqualTo("{\"visible\":true}");
        for (var repetition = 0; repetition < 2; repetition++) {
            assertThat(jonas.callApi("PUT", "/api/v1/me/online-visibility", "{\"visible\":false}")
                            .status())
                    .isEqualTo(204);
        }

        assertThat(jonas.callApi("/api/v1/me/online-visibility").body()).isEqualTo("{\"visible\":false}");
        assertThat(findJonasInList()).isEmpty();
        assertThat(call(mia, jonasUserId).getCode()).isEqualTo("PLAYER_NOT_AVAILABLE");

        jonas.callApi("DELETE", "/api/v1/me", null);
        assertThat(jdbc.sql("select count(*) from lobby.invisible_player where user_id = :userId")
                        .param("userId", UUID.fromString(jonasUserId))
                        .query(Integer.class)
                        .single())
                .isZero();
    }

    @Test
    void visitorsAndOtherWebsitesCannotConnect() {
        assertThat(openBrowser().openWebSocket("/ws/me", Browser.HUB).getRefusalStatus())
                .isEqualTo(401);
        assertThat(jonas.openWebSocket("/ws/me", "http://evil.example").getRefusalStatus())
                .isEqualTo(403);
        for (var path :
                List.of("/api/v1/me/calls", "/api/v1/me/online-visibility", getPath(lobby) + "/callable-players")) {
            assertThat(openBrowser().callApi(path).status()).as(path).isEqualTo(401);
        }
    }
}
