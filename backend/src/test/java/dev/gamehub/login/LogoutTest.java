package dev.gamehub.login;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.HubTest;
import org.junit.jupiter.api.Test;

class LogoutTest extends HubTest {

    @Test
    void loggingOutAlsoEndsTheLoginInKeycloak() {
        var browser = openBrowser().login("jonas");
        var sessions = KEYCLOAK.countOpenSessions("jonas");

        assertThat(browser.callApi("POST", "/api/v1/logout", null).status()).isEqualTo(204);

        assertThat(browser.callApi("/api/v1/me").status()).isEqualTo(401);
        assertThat(KEYCLOAK.countOpenSessions("jonas")).isEqualTo(sessions - 1);
        browser.openLogin();
        assertThat(browser.getPage().body()).as("asks for the password again").contains("name=\"password\"");
    }

    @Test
    void otherDevicesStayLoggedIn() {
        var phone = openBrowser().login("jonas");
        var laptop = openBrowser().login("jonas");

        phone.callApi("POST", "/api/v1/logout", null);

        assertThat(laptop.callApi("/api/v1/me").status()).isEqualTo(200);
    }

    @Test
    void anOutageOfKeycloakIsReported() {
        var browser = openBrowser().login("jonas");
        var csrf = browser.callApi("/api/v1/me").parseJson().path("csrf");

        KEYCLOAK.pause();
        try {
            var answer = browser.callApi(
                    "POST",
                    "/api/v1/logout",
                    null,
                    java.util.Map.of(
                            "Origin",
                            dev.gamehub.support.Browser.HUB,
                            csrf.path("headerName").asString(),
                            csrf.path("token").asString()));

            assertThat(answer.status()).isEqualTo(502);
            assertThat(answer.getCode()).isEqualTo("LOGOUT_INCOMPLETE");
            assertThat(browser.callApi("/api/v1/me").status())
                    .as("the hub itself")
                    .isEqualTo(401);
        } finally {
            KEYCLOAK.unpause();
        }
    }
}
