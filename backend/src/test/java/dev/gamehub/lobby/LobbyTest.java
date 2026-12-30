package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.registry.RegistryTest;
import dev.gamehub.support.Browser;
import dev.gamehub.support.Browser.Page;
import dev.gamehub.support.ImageRegistryContainer;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.function.Supplier;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/**
 * What players do with lobbies. Each test works with games and players of its own. The tests of sessions start from
 * here.
 */
public abstract class LobbyTest extends RegistryTest {

    @DynamicPropertySource
    static void checkInactivityOften(DynamicPropertyRegistry registry) {
        registry.add("gamehub.lobby.inactivity-check-interval", () -> "200ms");
    }

    /** Publishes a new game, which is then the one that {@link #slug} and the methods for developers mean. */
    protected String publishGame(int maxPlayers) {
        slug = "game-" + UUID.randomUUID().toString().substring(0, 8);
        createGame();
        approveVersion("1.0.0", maxPlayers);
        return slug;
    }

    protected void approveVersion(String version, int maxPlayers) {
        approveVersion(version, maxPlayers, Map.of());
    }

    protected void approveVersionWithLateJoin(String version, int maxPlayers) {
        approveVersion(version, maxPlayers, Map.of("lateJoin", true));
    }

    private void approveVersion(String version, int maxPlayers, Map<String, Object> furtherFields) {
        IMAGE_REGISTRY.pushImage("dev/" + slug, version, version, "amd64", "arm64");
        var manifest = createManifest(version);
        manifest.put("image", ImageRegistryContainer.NAME + "/dev/" + slug + ":" + version);
        manifest.put("maxPlayers", maxPlayers);
        manifest.putAll(furtherFields);
        assertThat(approve(submit(manifest).parseJson()).status()).isEqualTo(204);
    }

    /** @param name start of the username, which is also the display name */
    protected Browser registerPlayer(String name) {
        return openBrowserWithNewAccount(
                name + "-" + UUID.randomUUID().toString().substring(0, 8));
    }

    protected static Page requestLobby(Browser player, String gameSlug, boolean leaveCurrentLobby) {
        return player.callApi(
                "POST",
                "/api/v1/lobbies",
                toJson(Map.of("gameSlug", gameSlug, "leaveCurrentLobby", leaveCurrentLobby)));
    }

    protected static JsonNode createLobby(Browser player, String gameSlug) {
        var answer = requestLobby(player, gameSlug, false);
        assertThat(answer.status()).as(answer.body()).isEqualTo(201);
        return answer.parseJson();
    }

    protected static Page requestToJoin(Browser player, String inviteCode, boolean leaveCurrentLobby) {
        return player.callApi(
                "POST",
                "/api/v1/lobbies/join",
                toJson(Map.of("inviteCode", inviteCode, "leaveCurrentLobby", leaveCurrentLobby)));
    }

    protected static JsonNode joinLobby(Browser player, JsonNode lobby) {
        var answer = requestToJoin(player, getInviteCode(lobby), false);
        assertThat(answer.status()).as(answer.body()).isEqualTo(200);
        return answer.parseJson();
    }

    protected static Page setReady(Browser player, JsonNode lobby, boolean ready) {
        return player.callApi("PUT", getPath(lobby) + "/members/me/ready", toJson(Map.of("ready", ready)));
    }

    protected static Page leaveLobby(Browser player, JsonNode lobby) {
        return player.callApi("DELETE", getPath(lobby) + "/members/me", null);
    }

    protected static Page removeMember(Browser host, JsonNode lobby, String userId) {
        return host.callApi("DELETE", getPath(lobby) + "/members/" + userId, null);
    }

    protected static Page handOverHost(Browser host, JsonNode lobby, String userId) {
        return host.callApi("PUT", getPath(lobby) + "/host", toJson(Map.of("userId", userId)));
    }

    protected static Page changeGame(Browser host, JsonNode lobby, String gameSlug) {
        return host.callApi("PUT", getPath(lobby) + "/game", toJson(Map.of("gameSlug", gameSlug)));
    }

    /** The lobby as the player sees it now. */
    protected static JsonNode getLobby(Browser player, JsonNode lobby) {
        var answer = player.callApi(getPath(lobby));
        assertThat(answer.status()).as(answer.body()).isEqualTo(200);
        return answer.parseJson();
    }

    /** The ID of the lobby the player is in, or an empty text. */
    protected static String findCurrentLobbyId(Browser player) {
        var answer = player.callApi("/api/v1/me/lobby");
        if (answer.status() == 404) {
            assertThat(answer.getCode()).isEqualTo("NOT_IN_LOBBY");
            return "";
        }
        return getId(answer.parseJson());
    }

    protected static String getId(JsonNode lobby) {
        return lobby.path("id").asString();
    }

    protected static String getPath(JsonNode lobby) {
        return "/api/v1/lobbies/" + getId(lobby);
    }

    protected static String getInviteCode(JsonNode lobby) {
        return lobby.path("inviteCode").asString();
    }

    /** @param lobby as the player sees it */
    protected static JsonNode findOwnMember(JsonNode lobby) {
        for (var member : lobby.path("members")) {
            if (member.path("you").asBoolean()) return member;
        }
        throw new AssertionError("Not a member of " + lobby);
    }

    protected static String getOwnUserId(JsonNode lobby) {
        return findOwnMember(lobby).path("userId").asString();
    }

    protected static List<String> getUserIds(JsonNode lobby) {
        return lobby.path("members")
                .valueStream()
                .map(member -> member.path("userId").asString())
                .toList();
    }

    protected static String findHostUserId(JsonNode lobby) {
        var hostUserIds = lobby.path("members")
                .valueStream()
                .filter(member -> member.path("host").asBoolean())
                .map(member -> member.path("userId").asString())
                .toList();
        assertThat(hostUserIds).as("exactly one host").hasSize(1);
        return hostUserIds.getFirst();
    }

    /** Sends different requests at the same time. Returns the status of each answer, in any order. */
    protected static List<Integer> sendTogether(List<Supplier<Page>> requests) {
        var remainingRequests = new ConcurrentLinkedQueue<>(requests);
        // Which browser starts the threads makes no difference.
        return new Browser(0)
                .callInParallel(
                        requests.size(), () -> remainingRequests.remove().get());
    }

    /** For tests that only need the status. The tests of the module {@code session} start real sessions. */
    protected void setInGame(JsonNode lobby) {
        jdbc.sql("update lobby.lobby set status = 'IN_GAME' where id = :lobbyId")
                .param("lobbyId", UUID.fromString(getId(lobby)))
                .update();
    }
}
