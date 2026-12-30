package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeFactory;

class LobbyAccessTest extends LobbyTest {

    private record Call(String method, String path, String body) {}

    private static List<Call> createMemberCalls(JsonNode lobby) {
        return List.of(
                new Call("GET", getPath(lobby), null),
                new Call("PUT", getPath(lobby) + "/members/me/ready", toJson(Map.of("ready", true))),
                new Call("POST", getPath(lobby) + "/join-game", null),
                new Call("DELETE", getPath(lobby) + "/members/me", null));
    }

    private static List<Call> createHostCalls(JsonNode lobby, String userId, String gameSlug) {
        return List.of(
                new Call("DELETE", getPath(lobby) + "/members/" + userId, null),
                new Call("PUT", getPath(lobby) + "/host", toJson(Map.of("userId", userId))),
                new Call("PUT", getPath(lobby) + "/game", toJson(Map.of("gameSlug", gameSlug))));
    }

    private static Browser.Page send(Browser browser, Call call) {
        return browser.callApi(call.method(), call.path(), call.body());
    }

    @Test
    void whoeverIsNotAMemberDoesNotEvenLearnThatALobbyExists() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        var stranger = registerPlayer("stranger");
        var unknownLobby = JsonNodeFactory.instance
                .objectNode()
                .put("id", UUID.randomUUID().toString());

        for (var requestedLobby : List.<JsonNode>of(lobby, unknownLobby)) {
            var calls = new ArrayList<>(createMemberCalls(requestedLobby));
            calls.addAll(createHostCalls(requestedLobby, getOwnUserId(lobby), slug));
            for (var call : calls) {
                var answer = send(stranger, call);
                assertThat(answer.status()).as(call.toString()).isEqualTo(404);
                assertThat(answer.getCode()).as(call.toString()).isEqualTo("LOBBY_NOT_FOUND");
            }
        }
        assertThat(getLobby(mia, lobby)).isEqualTo(lobby);
    }

    @Test
    void membersCannotDoWhatOnlyTheHostCan() {
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var lobby = createLobby(mia, publishGame(4));
        var jonasUserId = getOwnUserId(joinLobby(jonas, lobby));
        var lobbyBefore = getLobby(mia, lobby);

        for (var userId : List.of(getOwnUserId(lobby), jonasUserId)) {
            for (var call : createHostCalls(lobby, userId, slug)) {
                var answer = send(jonas, call);
                assertThat(answer.status()).as(call.toString()).isEqualTo(403);
                assertThat(answer.getCode()).as(call.toString()).isEqualTo("NOT_THE_HOST");
            }
        }
        assertThat(getLobby(mia, lobby)).isEqualTo(lobbyBefore);
    }

    @Test
    void nobodySetsOthersToReady() {
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var lobby = createLobby(mia, publishGame(4));
        var jonasUserId = getOwnUserId(joinLobby(jonas, lobby));
        assertThat(setReady(jonas, lobby, false).status()).isEqualTo(204);

        var answer = mia.callApi(
                "PUT", getPath(lobby) + "/members/" + jonasUserId + "/ready", toJson(Map.of("ready", true)));

        assertThat(answer.status()).isGreaterThanOrEqualTo(400);
        assertThat(findOwnMember(getLobby(jonas, lobby)).path("ready").asBoolean(true))
                .isFalse();
    }

    @Test
    void visitorsHaveToLogIn() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        var visitor = openBrowser();
        var calls = new ArrayList<>(createMemberCalls(lobby));
        calls.addAll(createHostCalls(lobby, getOwnUserId(lobby), slug));
        calls.add(new Call("POST", "/api/v1/lobbies", toJson(Map.of("gameSlug", slug))));
        calls.add(new Call("POST", "/api/v1/lobbies/join", toJson(Map.of("inviteCode", getInviteCode(lobby)))));
        calls.add(new Call("GET", "/api/v1/me/lobby", null));

        for (var call : calls) {
            var answer = send(visitor, call);
            // Changes already fail at the CSRF token, which only a login provides.
            assertThat(answer.getCode())
                    .as(call.toString())
                    .isEqualTo("GET".equals(call.method()) ? "UNAUTHENTICATED" : "CSRF_TOKEN_INVALID");
        }
        assertThat(getLobby(mia, lobby)).isEqualTo(lobby);
    }
}
