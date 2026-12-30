package dev.gamehub.platform;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.HubTest;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/** With a few files in place of the real frontend, see src/test/resources/static. */
class FrontendTest extends HubTest {

    private static final String ENTRY_PAGE = "Entry page for the tests";

    private static String getHeader(Browser.Page page, String name) {
        return page.response().headers().firstValue(name).orElse("");
    }

    /** Also when a player reloads it or opens a link. */
    @ParameterizedTest
    @ValueSource(
            strings = {
                "/",
                "/lobby",
                "/join/ABCD2345",
                "/games/some-game",
                "/calls/6f1c0b0e-3b0a-4a53-9f3f-0d6a4f2f7a11",
                "/developer/games/some-game",
                "/invitation",
                "/?login=failed",
                "/does-not-exist"
            })
    void everyPageLeadsToTheFrontend(String path) {
        var page = openBrowser().callApi(path);

        assertThat(page.status()).isEqualTo(200);
        assertThat(page.body()).contains(ENTRY_PAGE);
        assertThat(getHeader(page, "Content-Type")).isEqualToIgnoringCase("text/html;charset=UTF-8");
        assertThat(getHeader(page, "Cache-Control")).isEqualTo("no-store");
        assertThat(getHeader(page, "Content-Security-Policy")).startsWith("default-src 'self'");
        assertThat(getHeader(page, "X-Robots-Tag"))
                .as("no search engine lists the hub")
                .contains("noindex");
        assertThat(getHeader(page, "Set-Cookie"))
                .as("nobody needs a session for it")
                .isEmpty();
    }

    @ParameterizedTest
    @CsvSource({"/assets/index-1a2b3c.js, 'max-age=31536000, public, immutable'", "/test-icon.svg, max-age=3600"})
    void filesAreCachedAsLongAsTheyStayTheSame(String path, String expectedCacheControl) {
        var file = openBrowser().callApi(path);

        assertThat(file.status()).isEqualTo(200);
        assertThat(file.body()).doesNotContain(ENTRY_PAGE);
        assertThat(getHeader(file, "Cache-Control")).isEqualTo(expectedCacheControl);
        assertThat(getHeader(file, "Last-Modified")).isEmpty();
    }

    /** Browsers refuse a service worker with another type, and it may only control what is below its own path. */
    @ParameterizedTest
    @CsvSource({"/test-worker.js, text/javascript", "/test-manifest.json, application/json"})
    void filesOfTheAppHaveTheirType(String path, String expectedType) {
        var file = openBrowser().callApi(path);

        assertThat(file.status()).isEqualTo(200);
        assertThat(getHeader(file, "Content-Type")).startsWith(expectedType);
    }

    /** A script of an older version. A page in its place would only cause confusing errors. */
    @ParameterizedTest
    @ValueSource(strings = {"/assets/index-older.js", "/unknown.png", "/application.yaml"})
    void aMissingFileIsNotAPage(String path) {
        var answer = openBrowser().callApi(path);

        assertThat(answer.status()).isEqualTo(404);
        assertThat(answer.getCode()).isEqualTo("NOT_FOUND");
    }

    /** Also if somebody writes the path in another way. */
    @ParameterizedTest
    @ValueSource(
            strings = {
                "/api",
                "/api/v1/unknown",
                "/api/v1/admin/games",
                "/%61pi/v1/admin/games",
                "/api/v1/%61dmin/games",
                "/ws/unknown",
                "/actuator",
                "/actuator/env",
                "/%61ctuator/env",
                "/game-api/v1/session",
                "/login/unknown",
                "/oauth2/unknown"
            })
    void nothingOfTheBackendCountsAsAPage(String path) {
        assertThat(openBrowser().callApi(path).getCode()).isEqualTo("UNAUTHENTICATED");
        assertThat(openBrowser().login("mia").callApi(path).body()).doesNotContain(ENTRY_PAGE);
    }

    @ParameterizedTest
    @ValueSource(strings = {"/", "/lobby", "/assets/index-1a2b3c.js"})
    void pagesCanOnlyBeRead(String path) {
        var answer = openBrowser().callApi("POST", path, "{}", Map.of("Origin", Browser.HUB));

        assertThat(answer.status()).isEqualTo(403);
    }

    /** In the cluster, the connection from the browser is only encrypted up to Traefik. */
    @Test
    void theHubKnowsFromTraefikThatTheConnectionIsEncrypted() {
        var headers = Map.of("X-Forwarded-Proto", "https");

        var page = openBrowser().callApi("GET", "/", null, headers);

        assertThat(getHeader(page, "Strict-Transport-Security")).isNotEmpty();
        assertThat(getHeader(openBrowser().callApi("/"), "Strict-Transport-Security"))
                .isEmpty();
    }
}
