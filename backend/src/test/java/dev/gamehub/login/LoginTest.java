package dev.gamehub.login;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import dev.gamehub.support.Browser;
import dev.gamehub.support.HubTest;
import java.util.Map;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.jdbc.core.simple.JdbcClient;

class LoginTest extends HubTest {

    @Autowired
    private JdbcClient jdbc;

    @Test
    void newPlayersRegisterWithNothingButNameAndPassword() {
        var browser = browser().register("lena", "correct horse");

        var me = browser.api("/api/v1/me");
        assertThat(me.status()).isEqualTo(200);
        assertThat(me.json().path("displayName").asString()).isEqualTo("lena");
        assertThat(me.json().path("roles").toString()).isEqualTo("[\"PLAYER\"]");
        assertThat(KEYCLOAK.user("lena").properties())
                .extracting(Map.Entry::getKey)
                .contains("username")
                .doesNotContain("email", "firstName", "lastName", "attributes");
    }

    @Test
    void theRegistrationAsksForNoPersonalData() {
        var browser = browser();
        browser.openRegistration();

        assertThat(Pattern.compile("<input[^>]* name=\"([^\"]+)\"")
                        .matcher(browser.page().body())
                        .results()
                        .map(input -> input.group(1)))
                .containsExactlyInAnyOrder("locale", "username", "password", "password-confirm");
    }

    @Test
    void notEvenAnAdminCanStoreAnEmailAddress() {
        assertThatThrownBy(() -> KEYCLOAK.setEmail("jonas", "jonas@example.test"))
                .hasMessageContaining("does not store email addresses");
    }

    @Test
    void theLoginEndsOnTheStartPage() {
        var browser = browser().login("mia");

        assertThat(browser.page().address()).hasToString(Browser.HUB + "/");
    }

    @Test
    void rolesComeFromKeycloak() {
        var admin = browser().login("admin");

        assertThat(admin.api("/api/v1/me").json().path("roles").toString()).isEqualTo("[\"PLAYER\",\"ADMIN\"]");
    }

    @Test
    void withoutLoginThereIsNoProfile() {
        for (var method : new String[] {"GET", "PATCH", "DELETE"}) {
            var answer = browser().api(method, "/api/v1/me", null, Map.of("Origin", Browser.HUB));

            assertThat(answer.status()).as(method).isIn(401, 403);
            assertThat(answer.response().headers().firstValue("Content-Type").orElseThrow())
                    .startsWith("application/problem+json");
        }
        assertThat(browser().api("/api/v1/me").code()).isEqualTo("UNAUTHENTICATED");
    }

    @Test
    void theCookieCannotBeReadOrOverwrittenByGames() {
        var browser = browser().login("mia");

        assertThat(browser.hubCookies()).containsOnlyKeys("__Host-GAMEHUB");
        assertThat(browser.page().response().headers().allValues("Set-Cookie"))
                .singleElement()
                .asString()
                .contains("Path=/;", "Secure", "HttpOnly", "SameSite=Lax")
                .doesNotContain("Domain");
    }

    @Test
    void theLoginReplacesTheSessionFromBefore() {
        var browser = browser();
        browser.openLogin();
        var before = browser.hubCookies().get("__Host-GAMEHUB");
        browser.submit(Map.of("username", "mia", "password", "mia-local"));

        assertThat(browser.hubCookies().get("__Host-GAMEHUB")).isNotBlank().isNotEqualTo(before);
    }

    @Test
    void noKeycloakTokenReachesTheBrowser() {
        var browser = browser().login("mia");
        browser.api("/api/v1/me");
        browser.api("POST", "/api/v1/logout", null);

        // Every JWT starts with an encoded {".
        assertThat(browser.receivedFromHub()).contains("__Host-GAMEHUB").doesNotContain("eyJ");
    }

    @Test
    void aRestartLogsNobodyOut() {
        var browser = browser().register("restart", "correct horse");

        try (var restarted = new SpringApplicationBuilder(dev.gamehub.GameHubApplication.class)
                .run(
                        "--server.port=0",
                        "--spring.datasource.url=" + POSTGRES.getJdbcUrl(),
                        "--spring.datasource.username=" + POSTGRES.getUsername(),
                        "--spring.datasource.password=" + POSTGRES.getPassword(),
                        "--gamehub.public-url=" + Browser.HUB,
                        "--gamehub.keycloak.realm-url=" + KEYCLOAK.realmUrl(),
                        "--gamehub.keycloak.client-id=gamehub",
                        "--gamehub.keycloak.client-secret=gamehub-local")) {
            browser.hubMovedTo(
                    ((WebServerApplicationContext) restarted).getWebServer().getPort());

            assertThat(browser.api("/api/v1/me").json().path("displayName").asString())
                    .isEqualTo("restart");
        }
    }

    @Test
    void theLoginLastsSevenDaysWithoutUse() {
        var browser = browser().login("dev");
        timePassesForSessions(6 * 24 + 23);
        assertThat(browser.api("/api/v1/me").status()).isEqualTo(200);

        // Using it starts the seven days again.
        timePassesForSessions(6 * 24 + 23);
        assertThat(browser.api("/api/v1/me").status()).isEqualTo(200);

        timePassesForSessions(7 * 24 + 1);
        assertThat(browser.api("/api/v1/me").status()).isEqualTo(401);
    }

    /** Spring Session has its own clock, so its records are moved into the past instead. */
    private void timePassesForSessions(int hours) {
        jdbc.sql("""
                        update platform.spring_session
                        set last_access_time = last_access_time - :ms, expiry_time = expiry_time - :ms""").param("ms", hours * 3_600_000L).update();
    }

    @Test
    void severalTabsMayLoadAtTheSameTimeRightAfterTheLogin() {
        for (var round = 0; round < 5; round++) {
            var browser = browser().login("mia");

            var answers = browser.apiInParallel("/api/v1/me", 8);

            assertThat(answers).containsOnly(200);
        }
    }

    /** For example after an update of a library changed the stored classes. */
    @Test
    void anUnreadableSessionOnlyMeansLoggingInAgain() {
        var browser = browser().login("dev");
        jdbc.sql("update platform.spring_session_attributes set attribute_bytes = 'broken'::bytea")
                .update();

        assertThat(browser.api("/api/v1/me").status()).isEqualTo(401);
        // Keycloak still knows the player and does not ask for the password.
        browser.openLogin();
        assertThat(browser.api("/api/v1/me").status()).isEqualTo(200);
    }

    @Test
    void aFailedLoginEndsOnTheStartPageWithAHint() {
        var browser = browser();
        browser.open("/login/oauth2/code/keycloak?error=access_denied&state=made-up");

        assertThat(browser.page().address()).hasToString(Browser.HUB + "/?login=failed");
    }

    @Test
    void onlyTheReadinessIsPublic() {
        assertThat(browser().api("/actuator/health/readiness").status()).isEqualTo(200);
        assertThat(browser().api("/actuator/env").status()).isEqualTo(401);
        assertThat(browser().login("admin").api("/actuator/env").status()).isEqualTo(403);
    }
}
