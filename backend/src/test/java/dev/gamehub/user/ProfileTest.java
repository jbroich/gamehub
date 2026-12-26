package dev.gamehub.user;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.HubTest;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;

class ProfileTest extends HubTest {

    private static Browser.Page changeDisplayName(Browser browser, String name) {
        return browser.callApi("PATCH", "/api/v1/me", new JsonMapper().writeValueAsString(Map.of("displayName", name)));
    }

    private static String readDisplayName(Browser browser) {
        return browser.callApi("/api/v1/me").parseJson().path("displayName").asString();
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
        var mia = openBrowser().login("mia");

        assertThat(changeDisplayName(mia, entered).status()).isEqualTo(204);

        assertThat(readDisplayName(mia)).isEqualTo(stored);
        assertThat(readDisplayName(openBrowser().login("mia")))
                .as("at the next login")
                .isEqualTo(stored);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", " ", "a", "123456789012345678901", "a\nb", "a\u202eb", "a\u200bb", "!!"})
    void anInvalidDisplayNameIsRefused(String name) {
        var mia = openBrowser().login("mia");
        var before = readDisplayName(mia);

        var answer = changeDisplayName(mia, name);

        assertThat(answer.status()).isEqualTo(400);
        assertThat(answer.getCode()).isEqualTo("DISPLAY_NAME_INVALID");
        assertThat(readDisplayName(mia)).isEqualTo(before);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{", "[]", "{\"displayName\":{}}"})
    void aRequestThatCannotBeReadIsRefused(String body) {
        var answer = openBrowser().login("mia").callApi("PATCH", "/api/v1/me", body);

        assertThat(answer.status()).isEqualTo(400);
        assertThat(answer.getCode()).isEqualTo("REQUEST_INVALID");
        assertThat(answer.parseJson().path("type").asString()).isEqualTo(Browser.HUB + "/problems/request-invalid");
    }

    private static String readLanguage(Browser browser) {
        return browser.callApi("/api/v1/me").parseJson().path("language").asString("");
    }

    @Test
    void theLanguageBelongsToTheAccount() {
        var username = "polyglot";
        var phone = openBrowser().register(username, "correct horse");
        assertThat(readLanguage(phone)).as("not chosen yet").isEmpty();

        assertThat(phone.callApi("PATCH", "/api/v1/me", "{\"language\":\"DE\"}").status())
                .isEqualTo(204);

        var laptop = openBrowser().login(username, "correct horse");
        assertThat(readLanguage(laptop)).isEqualTo("DE");
        assertThat(readDisplayName(laptop)).as("stays as it is").isEqualTo(username);
        changeDisplayName(laptop, "Polly");
        assertThat(readLanguage(phone)).as("stays as it is").isEqualTo("DE");
        assertThat(phone.callApi("PATCH", "/api/v1/me", "{\"language\":\"FR\"}").getCode())
                .isEqualTo("REQUEST_INVALID");
    }

    @Test
    void changingNameAndLanguageAtTheSameTimeKeepsBoth() {
        var browser = openBrowser().register("hasty", "correct horse");
        for (var round = 0; round < 10; round++) {
            var newName = "Hasty " + round;
            var newLanguage = round % 2 == 0 ? "DE" : "EN";
            var changes = new ConcurrentLinkedQueue<>(
                    List.of("{\"displayName\":\"" + newName + "\"}", "{\"language\":\"" + newLanguage + "\"}"));

            browser.callInParallel(2, () -> browser.callApi("PATCH", "/api/v1/me", changes.remove()));

            assertThat(readDisplayName(browser)).isEqualTo(newName);
            assertThat(readLanguage(browser)).isEqualTo(newLanguage);
        }
    }

    @Test
    void twoPlayersMayHaveTheSameName() {
        var mia = openBrowser().login("mia");
        var jonas = openBrowser().login("jonas");

        changeDisplayName(mia, "Max");

        assertThat(changeDisplayName(jonas, "Max").status()).isEqualTo(204);
    }

    @Test
    void theFirstLoginOnTwoDevicesAtTheSameTimeCreatesOneProfile() throws Exception {
        openBrowser().register("twice", "correct horse").callApi("DELETE", "/api/v1/me", null);
        Callable<Integer> login = () -> openBrowser()
                .login("twice", "correct horse")
                .callApi("/api/v1/me")
                .status();

        try (var devices = Executors.newFixedThreadPool(4)) {
            for (var status : devices.invokeAll(List.of(login, login, login, login))) {
                assertThat(status.get()).isEqualTo(200);
            }
        }
    }

    @Test
    void deletingTheAccountRemovesItFromTheHubAndFromKeycloak() {
        var phone = openBrowser().register("gone", "correct horse");
        var laptop = openBrowser().login("gone", "correct horse");
        changeDisplayName(phone, "Secret Name");

        assertThat(phone.callApi("DELETE", "/api/v1/me", null).status()).isEqualTo(204);

        assertThat(phone.callApi("/api/v1/me").status()).isEqualTo(401);
        assertThat(laptop.callApi("/api/v1/me").status()).as("on other devices").isEqualTo(401);

        openDeletion(phone);
        phone.submit(Map.of());
        assertThat(KEYCLOAK.findUser("gone").isMissingNode()).isTrue();
    }

    @Test
    void whoeverChangesTheirMindInKeycloakStartsWithAFreshProfile() {
        var browser = openBrowser().register("undecided", "correct horse");
        changeDisplayName(browser, "Old Name");
        browser.callApi("DELETE", "/api/v1/me", null);

        openDeletion(browser);
        browser.submit(Map.of("cancel-aia", "true"));

        assertThat(readDisplayName(browser)).isEqualTo("undecided");
        assertThat(KEYCLOAK.findUser("undecided").isMissingNode()).isFalse();
    }

    /** Possible if the login on one device overlaps with the deletion on another. */
    @Test
    void aLoginWithoutAProfileEnds() {
        var browser = openBrowser().register("orphan", "correct horse");
        jdbc.sql("delete from user_account.app_user where display_name = 'orphan'")
                .update();

        assertThat(browser.callApi("/api/v1/me").getCode()).isEqualTo("UNAUTHENTICATED");

        browser.openLogin();
        assertThat(readDisplayName(browser)).isEqualTo("orphan");
    }

    /** More requests than database connections. None of them may wait for a second connection while it holds one. */
    @Test
    void manyDeletionsAtTheSameTimeDoNotBlockTheHub() {
        var browser = openBrowser().register("impatient", "correct horse");
        var csrf = browser.callApi("/api/v1/me").parseJson().path("csrf");
        var headers = Map.of(
                "Origin",
                Browser.HUB,
                csrf.path("headerName").asString(),
                csrf.path("token").asString());

        var statuses = browser.callInParallel(15, () -> browser.callApi("DELETE", "/api/v1/me", null, headers));

        // Whoever comes last is no longer logged in.
        assertThat(statuses).contains(204).isSubsetOf(204, 401, 403);
        assertThat(browser.callApi("/api/v1/me").status()).isEqualTo(401);
    }

    /** Keycloak wants to know the password again, unless the player has only just entered it. */
    private static void openDeletion(Browser browser) {
        browser.open("/oauth2/authorization/keycloak?action=delete-account");
        if (browser.getPage().body().contains("name=\"password\"")) {
            browser.submit(Map.of("password", "correct horse"));
        }
        assertThat(browser.getPage().body()).contains("kc-deleteaccount-form");
    }
}
