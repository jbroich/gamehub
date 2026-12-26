package dev.gamehub.user;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.HubTest;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

class ProfileTest extends HubTest {

    @Autowired
    private JdbcClient jdbc;

    private static Browser.Page rename(Browser browser, String name) {
        return browser.api("PATCH", "/api/v1/me", new JsonMapper().writeValueAsString(Map.of("displayName", name)));
    }

    private static String nameOf(Browser browser) {
        return browser.api("/api/v1/me").json().path("displayName").asString();
    }

    @ParameterizedTest
    @CsvSource({
        "Mia, Mia",
        "'  Mia   die  Große ', Mia die Große",
        "李小龙, 李小龙",
        "Zoë 🎲, Zoë 🎲",
        "ab, ab",
        "12345678901234567890, 12345678901234567890"
    })
    void theDisplayNameCanBeChanged(String entered, String stored) {
        var mia = browser().login("mia");

        assertThat(rename(mia, entered).status()).isEqualTo(204);

        assertThat(nameOf(mia)).isEqualTo(stored);
        assertThat(nameOf(browser().login("mia"))).as("at the next login").isEqualTo(stored);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", " ", "a", "123456789012345678901", "a\nb", "a\u202eb", "a\u200bb", "!!"})
    void anInvalidDisplayNameIsRefused(String name) {
        var mia = browser().login("mia");
        var before = nameOf(mia);

        var answer = rename(mia, name);

        assertThat(answer.status()).isEqualTo(400);
        assertThat(answer.code()).isEqualTo("DISPLAY_NAME_INVALID");
        assertThat(nameOf(mia)).isEqualTo(before);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{", "[]", "{\"displayName\":{}}"})
    void aRequestThatCannotBeReadIsRefused(String body) {
        var answer = browser().login("mia").api("PATCH", "/api/v1/me", body);

        assertThat(answer.status()).isEqualTo(400);
        assertThat(answer.code()).isEqualTo("REQUEST_INVALID");
        assertThat(answer.json().path("type").asString()).isEqualTo(Browser.HUB + "/problems/request-invalid");
    }

    @Test
    void twoPlayersMayHaveTheSameName() {
        var mia = browser().login("mia");
        var jonas = browser().login("jonas");

        rename(mia, "Max");

        assertThat(rename(jonas, "Max").status()).isEqualTo(204);
    }

    @Test
    void theFirstLoginOnTwoDevicesAtTheSameTimeCreatesOneProfile() throws Exception {
        browser().register("twice", "correct horse").api("DELETE", "/api/v1/me", null);
        Callable<Integer> login = () ->
                browser().login("twice", "correct horse").api("/api/v1/me").status();

        try (var devices = Executors.newFixedThreadPool(4)) {
            for (var status : devices.invokeAll(List.of(login, login, login, login))) {
                assertThat(status.get()).isEqualTo(200);
            }
        }
    }

    @Test
    void deletingTheAccountRemovesItFromTheHubAndFromKeycloak() {
        var phone = browser().register("gone", "correct horse");
        var laptop = browser().login("gone", "correct horse");
        rename(phone, "Secret Name");

        assertThat(phone.api("DELETE", "/api/v1/me", null).status()).isEqualTo(204);

        assertThat(phone.api("/api/v1/me").status()).isEqualTo(401);
        assertThat(laptop.api("/api/v1/me").status()).as("on other devices").isEqualTo(401);

        openDeletion(phone);
        phone.submit(Map.of());
        assertThat(KEYCLOAK.user("gone").isMissingNode()).isTrue();
    }

    @Test
    void whoeverChangesTheirMindInKeycloakStartsWithAFreshProfile() {
        var browser = browser().register("undecided", "correct horse");
        rename(browser, "Old Name");
        browser.api("DELETE", "/api/v1/me", null);

        openDeletion(browser);
        browser.submit(Map.of("cancel-aia", "true"));

        assertThat(nameOf(browser)).isEqualTo("undecided");
        assertThat(KEYCLOAK.user("undecided").isMissingNode()).isFalse();
    }

    /** Possible if the login on one device overlaps with the deletion on another. */
    @Test
    void aLoginWithoutAProfileEnds() {
        var browser = browser().register("orphan", "correct horse");
        jdbc.sql("delete from user_account.app_user where display_name = 'orphan'")
                .update();

        assertThat(browser.api("/api/v1/me").code()).isEqualTo("UNAUTHENTICATED");

        browser.openLogin();
        assertThat(nameOf(browser)).isEqualTo("orphan");
    }

    /** Keycloak wants to know the password again, unless the player has only just entered it. */
    private static void openDeletion(Browser browser) {
        browser.open("/oauth2/authorization/keycloak?action=delete-account");
        if (browser.page().body().contains("name=\"password\"")) {
            browser.submit(Map.of("password", "correct horse"));
        }
        assertThat(browser.page().body()).contains("kc-deleteaccount-form");
    }
}
