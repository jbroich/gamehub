package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import java.io.IOException;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** The hub and the Game API share a web server, but not a port. */
class GameApiPortTest extends SessionTest {

    /** Also with a valid token, and also for whoever is logged in. */
    @Test
    void theGameApiIsNotReachableOnThePublicPort() {
        var sessionId = startRunningGame();
        var headers = Map.of("Authorization", "Bearer " + createInstanceToken(sessionId), "Origin", Browser.HUB);

        for (var operation : GameApiContract.findOperations()) {
            var methodAndPath = operation.split(" ");
            var path = "/game-api/v1" + GameApiContract.createPath(operation);
            for (var browser : List.of(openBrowser(), mia, admin)) {
                var answer = browser.callApi(methodAndPath[0], path, null, headers);
                assertThat(answer.status()).as(operation).isIn(401, 403);
                assertThat(answer.getCode())
                        .as("not even an answer of the Game API")
                        .isNotEqualTo("TOKEN_INVALID");
            }
            // With everything that a change in the hub needs.
            assertThat(admin.callApi(methodAndPath[0], path, "{}").getCode()).isIn("ACCESS_DENIED", "UNAUTHENTICATED");
        }
        assertThat(connectInstance(sessionId).getSession().status()).isEqualTo(200);
    }

    @Test
    void anInstanceTokenOpensNothingInTheHub() {
        var headers = Map.of("Authorization", "Bearer " + createInstanceToken(startRunningGame()));

        var answer = openBrowser().callApi("GET", "/api/v1/me", null, headers);

        assertThat(answer.getCode()).isEqualTo("UNAUTHENTICATED");
    }

    @Test
    void nothingElseIsReachableOnThePortForGames() {
        var instance = connectInstance(startRunningGame());
        var visitor = new GameInstance(getGameApiPort(), null);
        // All of these answer on the public port.
        assertThat(openBrowser().callApi("/api/v1/games").status()).isEqualTo(200);
        assertThat(openBrowser().callApi("/actuator/health").status()).isEqualTo(200);
        assertThat(openBrowser().callApi("/lobby").status()).isEqualTo(200);
        assertThat(openBrowser().callApi("/oauth2/authorization/keycloak").status())
                .isEqualTo(302);

        for (var path : List.of(
                "/",
                "/lobby",
                "/assets/index-1a2b3c.js",
                "/api/v1/games",
                "/api/v1/me",
                "/actuator/health",
                "/oauth2/authorization/keycloak",
                "/login/oauth2/code/keycloak",
                "/error",
                "/game-api/v1/unknown",
                "/game-api/v2/session")) {
            assertThat(instance.send("GET", path, null, null).status()).as(path).isEqualTo(404);
            assertThat(visitor.send("GET", path, null, null).status()).as(path).isEqualTo(401);
        }
        assertThat(instance.send("POST", "/api/v1/logout", null, null).status()).isEqualTo(404);
    }

    /** The port in this header is only a claim of the caller. */
    @Test
    void theHostHeaderDoesNotDecide() {
        var sessionId = startRunningGame();
        var token = createInstanceToken(sessionId);

        assertThat(sendWithHost(port, "localhost:" + getGameApiPort(), "/game-api/v1/session", token))
                .doesNotStartWith("HTTP/1.1 200")
                .doesNotContain(sessionId);
        assertThat(sendWithHost(getGameApiPort(), "localhost:" + port, "/api/v1/games", token))
                .startsWith("HTTP/1.1 404");
        assertThat(sendWithHost(getGameApiPort(), "localhost:" + port, "/game-api/v1/session", token))
                .startsWith("HTTP/1.1 200")
                .contains(sessionId);
    }

    /** By hand, because Java does not let its clients choose the header. */
    private static String sendWithHost(int port, String host, String path, String token) {
        var request = "GET " + path + " HTTP/1.1\r\nHost: " + host + "\r\nX-Forwarded-Host: " + host
                + "\r\nX-Forwarded-Port: " + host.split(":")[1] + "\r\nForwarded: host=\"" + host
                + "\"\r\nAuthorization: Bearer " + token + "\r\nConnection: close\r\n\r\n";
        try (var socket = new Socket("localhost", port)) {
            socket.getOutputStream().write(request.getBytes(StandardCharsets.US_ASCII));
            return new String(socket.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException exception) {
            throw new AssertionError(exception);
        }
    }

    @Test
    void nothingAboutAPlayerIsKeptBetweenCallsOfAGame() {
        var instance = connectInstance(startRunningGame());

        var headers = instance.getSession().response().headers();

        assertThat(headers.map()).doesNotContainKey("set-cookie");
        assertThat(headers.map()).doesNotContainKey("access-control-allow-origin");
    }
}
