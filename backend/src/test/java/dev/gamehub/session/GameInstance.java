package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser.Page;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.Map;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Behaves like the backend of a game. Compares every answer of the hub with the contract, so each test that uses it
 * also proves that the hub keeps to it.
 */
public class GameInstance {

    private static final JsonMapper JSON = new JsonMapper();

    private final HttpClient http = HttpClient.newHttpClient();
    private final String hubAddress;
    private final String authorization;

    /** @param authorization the whole header, or null to leave it out */
    GameInstance(int gameApiPort, String authorization) {
        this.hubAddress = "http://localhost:" + gameApiPort;
        this.authorization = authorization;
    }

    public Page getSession() {
        return call("GET /session", null);
    }

    public Page redeem(String oneTimeCode) {
        return call("POST /tickets/redeem", JSON.writeValueAsString(Map.of("ticket", oneTimeCode)));
    }

    public Page sendHeartbeat() {
        return call("POST /heartbeat", null);
    }

    public Page submitResult(String jsonBody) {
        return call("PUT /result", jsonBody);
    }

    /** @param players the content of the list with the results of this round */
    public Page submitRound(int round, String players) {
        return call("PUT /rounds/{round}", "/rounds/" + round, "{\"players\": [" + players + "]}", "application/json");
    }

    /** The player ID of the participant who started the session. */
    public String findHostPlayerId() {
        return findPlayerId(true);
    }

    /** The player ID of the only other participant. */
    public String findOtherPlayerId() {
        return findPlayerId(false);
    }

    private String findPlayerId(boolean host) {
        return getSession()
                .parseJson()
                .path("players")
                .valueStream()
                .filter(player -> player.path("host").asBoolean() == host)
                .map((JsonNode player) -> player.path("playerId").asString())
                .findFirst()
                .orElseThrow();
    }

    /** @param operation as in the contract, for example {@code GET /session} */
    public Page call(String operation, String jsonBody) {
        return call(operation, jsonBody, "application/json");
    }

    public Page call(String operation, String body, String contentType) {
        // Any round is good enough for calls that are about something else.
        return call(operation, operation.split(" ")[1].replace("{round}", "1"), body, contentType);
    }

    private Page call(String operation, String path, String body, String contentType) {
        var answer = send(operation.split(" ")[0], "/game-api/v1" + path, body, contentType);
        // The guide tells games to try again after these, whatever they contain.
        if (answer.status() < 500) {
            GameApiContract.assertAnswerMatches(
                    operation,
                    answer.status(),
                    answer.response().headers().firstValue("Content-Type").orElse(""),
                    answer.body());
        }
        if (answer.status() < 300) {
            assertThat(GameApiContract.findRequestErrors(operation, body))
                    .as("the hub accepted %s", body)
                    .isEmpty();
        }
        return answer;
    }

    /** Without the contract, for everything that is not part of it. */
    public Page send(String method, String path, String body, String contentType) {
        var request = HttpRequest.newBuilder(URI.create(hubAddress + path))
                .method(method, body == null ? BodyPublishers.noBody() : BodyPublishers.ofString(body));
        if (body != null && contentType != null) request.header("Content-Type", contentType);
        if (authorization != null) request.header("Authorization", authorization);
        HttpResponse<String> response;
        try {
            response = http.send(request.build(), BodyHandlers.ofString());
        } catch (IOException exception) {
            throw new AssertionError(method + " " + path + " failed", exception);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new AssertionError(exception);
        }
        assertThat(response.headers().firstValue("Set-Cookie")).as("no cookies").isEmpty();
        return new Page(response.uri(), response.statusCode(), response.body(), response);
    }
}
