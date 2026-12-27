package dev.gamehub.login;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import dev.gamehub.support.Browser;
import dev.gamehub.support.HubTest;
import java.util.Map;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.WebServerApplicationContext;

class LoginTest extends HubTest {

    @Test
    void newPlayersRegisterWithNothingButNameAndPassword() {
        var browser = openBrowser().register("lena", "correct horse");

        var me = browser.callApi("/api/v1/me");
        assertThat(me.status()).isEqualTo(200);
        assertThat(me.parseJson().path("displayName").asString()).isEqualTo("lena");
        assertThat(me.parseJson().path("roles").toString()).isEqualTo("[\"PLAYER\"]");
        assertThat(KEYCLOAK.findUser("lena").properties())
                .extracting(Map.Entry::getKey)
                .contains("username")
                .doesNotContain("email", "firstName", "lastName", "attributes");
    }

    @Test
    void theRegistrationAsksForNoPersonalData() {
        var browser = openBrowser();
        browser.openRegistration();

        assertThat(Pattern.compile("<input[^>]* name=\"([^\"]+)\"")
                        .matcher(browser.getPage().body())
                        .results()
                        .map(input -> input.group(1)))
                .containsExactlyInAnyOrder("locale", "username", "password", "password-confirm");
    }

    @ParameterizedTest
    @CsvSource({"de, Benutzername", "en, Username"})
    void theLoginPageFollowsTheChosenLanguage(String language, String label) {
        var browser = openBrowser();
        browser.open("/oauth2/authorization/keycloak?language=" + language);

        assertThat(browser.getPage().body()).contains(label, "/login/gamehub/css/gamehub.css");
    }

    @Test
    void notEvenAnAdminCanStoreAnEmailAddress() {
        assertThatThrownBy(() -> KEYCLOAK.setEmail("jonas", "jonas@example.test"))
                .hasMessageContaining("does not store email addresses");
    }

    @Test
    void theLoginEndsOnTheStartPage() {
        var browser = openBrowser().login("mia");

        assertThat(browser.getPage().address()).hasToString(Browser.HUB + "/");
    }

    @ParameterizedTest
    @CsvSource({
        "/join/ABCD2345, /join/ABCD2345",
        "/games/quiz-battle, /games/quiz-battle",
        "//evil.example/join/ABCD2345, /",
        "https://evil.example, /",
        "/join/..%2F..%2Fapi, /",
        "/profile, /"
    })
    void theLoginLeadsBackToKnownPagesOnly(String wantedPath, String reachedPath) {
        var browser = openBrowser();
        browser.open("/oauth2/authorization/keycloak?returnTo=" + wantedPath);
        browser.submit(Map.of("username", "mia", "password", "mia-local"));

        assertThat(browser.getPage().address()).hasToString(Browser.HUB + reachedPath);
    }

    @Test
    void anInterruptedLoginDoesNotDecideWhereTheNextOneLeads() {
        var browser = openBrowser();
        browser.open("/oauth2/authorization/keycloak?returnTo=/join/ABCD2345");

        browser.login("mia");

        assertThat(browser.getPage().address()).hasToString(Browser.HUB + "/");
    }

    @Test
    void rolesComeFromKeycloak() {
        var admin = openBrowser().login("admin");

        assertThat(admin.callApi("/api/v1/me").parseJson().path("roles").toString())
                .isEqualTo("[\"PLAYER\",\"ADMIN\"]");
    }

    @Test
    void withoutLoginThereIsNoProfile() {
        for (var method : new String[] {"GET", "PATCH", "DELETE"}) {
            var answer = openBrowser().callApi(method, "/api/v1/me", null, Map.of("Origin", Browser.HUB));

            assertThat(answer.status()).as(method).isIn(401, 403);
            assertThat(answer.response().headers().firstValue("Content-Type").orElseThrow())
                    .startsWith("application/problem+json");
        }
        assertThat(openBrowser().callApi("/api/v1/me").getCode()).isEqualTo("UNAUTHENTICATED");
    }

    @Test
    void theCookieCannotBeReadOrOverwrittenByGames() {
        var browser = openBrowser().login("mia");

        assertThat(browser.getHubCookies()).containsOnlyKeys("__Host-GAMEHUB");
        assertThat(browser.getPage().response().headers().allValues("Set-Cookie"))
                .singleElement()
                .asString()
                .contains("Path=/;", "Secure", "HttpOnly", "SameSite=Lax")
                .doesNotContain("Domain");
    }

    @Test
    void theLoginReplacesTheSessionFromBefore() {
        var browser = openBrowser();
        browser.openLogin();
        var before = browser.getHubCookies().get("__Host-GAMEHUB");
        browser.submit(Map.of("username", "mia", "password", "mia-local"));

        assertThat(browser.getHubCookies().get("__Host-GAMEHUB")).isNotBlank().isNotEqualTo(before);
    }

    @Test
    void noKeycloakTokenReachesTheBrowser() {
        var browser = openBrowser().login("mia");
        browser.callApi("/api/v1/me");
        browser.callApi("POST", "/api/v1/logout", null);

        // Every JWT starts with an encoded {" and has a dot after its first part. Without the dot,
        // random values such as the nonce match by chance.
        assertThat(browser.getReceivedFromHub())
                .contains("__Host-GAMEHUB")
                .doesNotContainPattern("eyJ[A-Za-z0-9_-]*\\.");
    }

    @Test
    void aRestartLogsNobodyOut() {
        var browser = openBrowser().register("restart", "correct horse");

        try (var restarted = new SpringApplicationBuilder(dev.gamehub.GameHubApplication.class)
                .run(
                        "--server.port=0",
                        "--spring.datasource.url=" + POSTGRES.getJdbcUrl(),
                        "--spring.datasource.username=" + POSTGRES.getUsername(),
                        "--spring.datasource.password=" + POSTGRES.getPassword(),
                        "--gamehub.public-url=" + Browser.HUB,
                        "--gamehub.keycloak.realm-url=" + KEYCLOAK.getRealmUrl(),
                        "--gamehub.keycloak.client-id=gamehub",
                        "--gamehub.keycloak.client-secret=gamehub-local",
                        "--gamehub.game-api.port=0",
                        "--gamehub.session.instance-token-key=test-instance-token-key-only-for-tests",
                        "--gamehub.session.instance-address=http://gs-{id}.play.localhost:8088",
                        "--gamehub.reconciler.game-api-url=http://hub.test:8081/game-api/v1")) {
            browser.setHubPort(
                    ((WebServerApplicationContext) restarted).getWebServer().getPort());

            assertThat(browser.callApi("/api/v1/me")
                            .parseJson()
                            .path("displayName")
                            .asString())
                    .isEqualTo("restart");
        }
    }

    @Test
    void theLoginLastsSevenDaysWithoutUse() {
        var browser = openBrowser().login("dev");
        moveSessionsIntoPast(6 * 24 + 23);
        assertThat(browser.callApi("/api/v1/me").status()).isEqualTo(200);

        // Using it starts the seven days again.
        moveSessionsIntoPast(6 * 24 + 23);
        assertThat(browser.callApi("/api/v1/me").status()).isEqualTo(200);

        moveSessionsIntoPast(7 * 24 + 1);
        assertThat(browser.callApi("/api/v1/me").status()).isEqualTo(401);
    }

    /** Spring Session has its own clock, so its records are moved into the past instead. */
    private void moveSessionsIntoPast(int hours) {
        jdbc.sql("""
                        update platform.spring_session
                        set last_access_time = last_access_time - :ms, expiry_time = expiry_time - :ms""").param("ms", hours * 3_600_000L).update();
    }

    @Test
    void severalTabsMayLoadAtTheSameTimeRightAfterTheLogin() {
        for (var round = 0; round < 5; round++) {
            var browser = openBrowser().login("mia");

            var answers = browser.callApiInParallel("/api/v1/me", 8);

            assertThat(answers).containsOnly(200);
        }
    }

    /** Otherwise only the tab that loaded last could change anything. */
    @Test
    void everyTabGetsAWorkingCsrfToken() {
        for (var round = 0; round < 5; round++) {
            var browser = openBrowser().login("mia");

            var statuses = browser.callInParallel(
                    6, () -> browser.callApi("PATCH", "/api/v1/me", "{\"displayName\":\"Mia\"}"));

            assertThat(statuses).containsOnly(204);
        }
    }

    /** For example after an update of a library changed the stored classes. */
    @Test
    void anUnreadableSessionOnlyMeansLoggingInAgain() {
        var browser = openBrowser().login("dev");
        jdbc.sql("update platform.spring_session_attributes set attribute_bytes = 'broken'::bytea")
                .update();

        assertThat(browser.callApi("/api/v1/me").status()).isEqualTo(401);
        // Keycloak still knows the player and does not ask for the password.
        browser.openLogin();
        assertThat(browser.callApi("/api/v1/me").status()).isEqualTo(200);
    }

    @Test
    void aFailedLoginEndsOnTheStartPageWithAHint() {
        var browser = openBrowser();
        browser.open("/login/oauth2/code/keycloak?error=access_denied&state=made-up");

        assertThat(browser.getPage().address()).hasToString(Browser.HUB + "/?login=failed");
    }

    @Test
    void onlyTheReadinessIsPublic() {
        assertThat(openBrowser().callApi("/actuator/health/readiness").status()).isEqualTo(200);
        assertThat(openBrowser().callApi("/actuator/env").status()).isEqualTo(401);
        assertThat(openBrowser().login("admin").callApi("/actuator/env").status())
                .isEqualTo(403);
    }
}
