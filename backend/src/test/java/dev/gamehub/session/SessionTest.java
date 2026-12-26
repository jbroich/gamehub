package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.lobby.LobbyTest;
import dev.gamehub.session.gameapi.InstanceTokens;
import dev.gamehub.session.lifecycle.SessionLifecycle;
import dev.gamehub.support.Browser;
import dev.gamehub.support.Browser.Page;
import java.util.Arrays;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.tomcat.TomcatWebServer;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import tools.jackson.databind.JsonNode;

/**
 * What players and games do with sessions. Nothing starts instances yet, so the tests report themselves that one is
 * ready.
 */
public abstract class SessionTest extends LobbyTest {

    @Autowired
    protected SessionLifecycle sessionLifecycle;

    @Autowired
    private InstanceTokens instanceTokens;

    @Autowired
    private WebServerApplicationContext applicationContext;

    protected Browser mia;
    protected Browser jonas;

    @BeforeEach
    void registerPlayers() {
        mia = registerPlayer("mia");
        jonas = registerPlayer("jonas");
    }

    /** The port of the web server that is not the public one. */
    protected int getGameApiPort() {
        var webServer = (TomcatWebServer) applicationContext.getWebServer();
        return Arrays.stream(webServer.getTomcat().getService().findConnectors())
                .map(connector -> connector.getLocalPort())
                .filter(connectorPort -> connectorPort != port)
                .findFirst()
                .orElseThrow();
    }

    /** A lobby with a new game in which everyone is ready. */
    protected JsonNode createReadyLobby(Browser host, Browser... others) {
        var lobby = createLobby(host, publishGame(8));
        for (var player : others) {
            joinLobby(player, lobby);
            setReady(player, lobby, true);
        }
        return lobby;
    }

    protected static Page requestStart(Browser player, JsonNode lobby) {
        return player.callApi("POST", getPath(lobby) + "/start", null);
    }

    /** Returns the ID of the session, whose instance is not ready yet. */
    protected static String startGame(Browser host, JsonNode lobby) {
        var answer = requestStart(host, lobby);
        assertThat(answer.status()).as(answer.body()).isEqualTo(202);
        assertThat(answer.parseJson().path("status").asString()).isEqualTo("STARTING");
        return getId(answer.parseJson());
    }

    /** Returns the ID of a session that players can enter. */
    protected String startRunningGame(Browser host, JsonNode lobby) {
        var sessionId = startGame(host, lobby);
        markRunning(sessionId);
        return sessionId;
    }

    /** Mia started a game with Jonas, and both can enter it. */
    protected String startRunningGame() {
        return startRunningGame(mia, createReadyLobby(mia, jonas));
    }

    protected void markRunning(String sessionId) {
        sessionLifecycle.markRunning(UUID.fromString(sessionId));
    }

    protected static Page requestCancel(Browser player, String sessionId) {
        return player.callApi("POST", "/api/v1/sessions/" + sessionId + "/cancel", null);
    }

    protected static Page requestEntry(Browser player, String sessionId) {
        return player.callApi("POST", "/api/v1/sessions/" + sessionId + "/ticket", null);
    }

    /** Returns only the one-time code, as the start page of the game would read it. */
    protected static String requestCode(Browser player, String sessionId) {
        var answer = requestEntry(player, sessionId);
        assertThat(answer.status()).as(answer.body()).isEqualTo(200);
        return answer.parseJson().path("address").asString().split("#gamehub_ticket=")[1];
    }

    protected String createInstanceToken(String sessionId) {
        return instanceTokens.createToken(UUID.fromString(sessionId));
    }

    protected GameInstance connectInstance(String sessionId) {
        return new GameInstance(getGameApiPort(), "Bearer " + createInstanceToken(sessionId));
    }

    /** The host wins, the other one is second. */
    protected static String createResult(GameInstance instance) {
        return """
                {"outcome": "COMPLETED", "players": [
                    {"playerId": "%s", "placement": 1, "score": 1200},
                    {"playerId": "%s", "placement": 2, "finished": false}]}""".formatted(instance.findHostPlayerId(), instance.findOtherPlayerId());
    }

    /** What the lobby shows about its last session. */
    protected static JsonNode getSession(Browser player, JsonNode lobby) {
        return getLobby(player, lobby).path("session");
    }
}
