package dev.gamehub.login;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.HubTest;
import org.junit.jupiter.api.Test;

class LogoutTest extends HubTest {

    @Test
    void loggingOutAlsoEndsTheLoginInKeycloak() {
        var browser = browser().login("jonas");
        var sessions = KEYCLOAK.openSessions("jonas");

        assertThat(browser.api("POST", "/api/v1/logout", null).status()).isEqualTo(204);

        assertThat(browser.api("/api/v1/me").status()).isEqualTo(401);
        assertThat(KEYCLOAK.openSessions("jonas")).isEqualTo(sessions - 1);
        browser.openLogin();
        assertThat(browser.page().body()).as("asks for the password again").contains("name=\"password\"");
    }

    @Test
    void otherDevicesStayLoggedIn() {
        var phone = browser().login("jonas");
        var laptop = browser().login("jonas");

        phone.api("POST", "/api/v1/logout", null);

        assertThat(laptop.api("/api/v1/me").status()).isEqualTo(200);
    }

    @Test
    void anOutageOfKeycloakIsReported() {
        var browser = browser().login("jonas");
        var csrf = browser.api("/api/v1/me").json().path("csrf");

        KEYCLOAK.pause();
        try {
            var answer = browser.api(
                    "POST",
                    "/api/v1/logout",
                    null,
                    java.util.Map.of(
                            "Origin",
                            dev.gamehub.support.Browser.HUB,
                            csrf.path("headerName").asString(),
                            csrf.path("token").asString()));

            assertThat(answer.status()).isEqualTo(502);
            assertThat(answer.code()).isEqualTo("LOGOUT_INCOMPLETE");
            assertThat(browser.api("/api/v1/me").status()).as("the hub itself").isEqualTo(401);
        } finally {
            KEYCLOAK.unpause();
        }
    }
}
