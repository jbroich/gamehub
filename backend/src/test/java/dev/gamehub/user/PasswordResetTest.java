package dev.gamehub.user;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.HubTest;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.logging.LogLevel;
import org.springframework.boot.logging.LoggingSystem;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

/** An admin passes on a link, and the player chooses a new password. */
class PasswordResetTest extends HubTest {

    private static final String OLD_PASSWORD = "correct horse";
    private static final String NEW_PASSWORD = "battery staple";

    @Autowired
    private LoggingSystem loggingSystem;

    private String username;

    @BeforeEach
    void createAccount() {
        username = "forgot-" + UUID.randomUUID().toString().substring(0, 8);
        KEYCLOAK.createUser(username, OLD_PASSWORD);
    }

    private static Browser.Page requestLink(Browser browser, String username) {
        return browser.callApi("POST", "/api/v1/admin/accounts/" + username + "/password-reset", null);
    }

    private String createCode() {
        var answer = requestLink(openBrowser().login("admin"), username);
        assertThat(answer.status()).as(answer.body()).isEqualTo(201);
        return answer.parseJson().path("code").asString();
    }

    private Browser.Page check(String code) {
        return openBrowser().callApi("POST", "/api/v1/password-resets/check", """
                {"code":"%s"}""".formatted(code));
    }

    private Browser.Page redeem(String code, String password) {
        return openBrowser().callApi("POST", "/api/v1/password-resets/redeem", """
                {"code":"%s","password":"%s"}""".formatted(code, password));
    }

    /** Asks Keycloak directly, with the client that its own account page uses. */
    private boolean isPasswordRight(String password) {
        try (var client = HttpClient.newHttpClient()) {
            var form = Map.of(
                            "grant_type",
                            "password",
                            "client_id",
                            "admin-cli",
                            "username",
                            username,
                            "password",
                            password)
                    .entrySet()
                    .stream()
                    .map(entry -> entry.getKey() + "=" + URLEncoder.encode(entry.getValue(), StandardCharsets.UTF_8))
                    .collect(Collectors.joining("&"));
            var request = HttpRequest.newBuilder(URI.create(KEYCLOAK.getRealmUrl() + "/protocol/openid-connect/token"))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(form))
                    .build();
            return client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode() == 200;
        } catch (java.io.IOException | InterruptedException exception) {
            throw new AssertionError(exception);
        }
    }

    @Test
    void thePlayerChoosesANewPassword() {
        var code = createCode();
        assertThat(isPasswordRight(OLD_PASSWORD)).as("until the link is used").isTrue();
        assertThat(check(code).parseJson().path("username").asString()).isEqualTo(username);

        assertThat(redeem(code, NEW_PASSWORD).status()).isEqualTo(204);

        assertThat(isPasswordRight(OLD_PASSWORD)).isFalse();
        var me = openBrowser().login(username, NEW_PASSWORD).callApi("/api/v1/me");
        assertThat(me.parseJson().path("displayName").asString()).isEqualTo(username);
    }

    /** Somebody else may have known the old password. */
    @Test
    void allOtherLoginsEnd() {
        var laptop = openBrowser().login(username, OLD_PASSWORD);
        var phone = openBrowser().login(username, OLD_PASSWORD);
        var somebodyElse = openBrowser().login("mia");

        redeem(createCode(), NEW_PASSWORD);

        assertThat(laptop.callApi("/api/v1/me").status()).isEqualTo(401);
        assertThat(phone.callApi("/api/v1/me").status()).isEqualTo(401);
        assertThat(KEYCLOAK.countOpenSessions(username)).isZero();
        assertThat(somebodyElse.callApi("/api/v1/me").status()).isEqualTo(200);
    }

    /** Keycloak makes everybody wait after too many wrong passwords. */
    @Test
    void whoeverTriedTooOftenDoesNotHaveToWait() {
        for (var attempt = 0; attempt < 35; attempt++) isPasswordRight("wrong password");
        assertThat(isPasswordRight(OLD_PASSWORD)).as("locked for a while").isFalse();

        redeem(createCode(), NEW_PASSWORD);

        assertThat(isPasswordRight(NEW_PASSWORD)).isTrue();
    }

    @Test
    void aLinkWorksOnce() {
        var code = createCode();
        redeem(code, NEW_PASSWORD);

        assertThat(check(code).getCode()).isEqualTo("PASSWORD_LINK_INVALID");
        assertThat(redeem(code, "another password").getCode()).isEqualTo("PASSWORD_LINK_INVALID");
        assertThat(isPasswordRight(NEW_PASSWORD)).isTrue();
    }

    @Test
    void ofSeveralAttemptsAtTheSameTimeOneCounts() {
        var code = createCode();

        var statuses = openBrowser().callInParallel(6, () -> redeem(code, NEW_PASSWORD));

        assertThat(statuses).containsOnlyOnce(204).containsOnly(204, 404);
    }

    @Test
    void aNewLinkReplacesTheOldOne() {
        var oldCode = createCode();
        var newCode = createCode();

        assertThat(check(oldCode).getCode()).isEqualTo("PASSWORD_LINK_INVALID");
        assertThat(redeem(newCode, NEW_PASSWORD).status()).isEqualTo(204);
    }

    @Test
    void aLinkExpiresAfterADay() {
        var code = createCode();
        clock.advance(Duration.ofDays(1));

        assertThat(check(code).getCode()).isEqualTo("PASSWORD_LINK_INVALID");
        assertThat(redeem(code, NEW_PASSWORD).getCode()).isEqualTo("PASSWORD_LINK_INVALID");
        assertThat(isPasswordRight(OLD_PASSWORD)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "short", "USERNAME"})
    void aRefusedPasswordDoesNotUseUpTheLink(String password) {
        var code = createCode();

        assertThat(redeem(code, password.replace("USERNAME", username)).getCode())
                .isEqualTo("PASSWORD_INVALID");

        assertThat(isPasswordRight(OLD_PASSWORD)).isTrue();
        assertThat(redeem(code, NEW_PASSWORD).status()).isEqualTo(204);
    }

    @Test
    void anOutageOfKeycloakDoesNotUseUpTheLink() {
        var code = createCode();

        KEYCLOAK.pause();
        try {
            assertThat(redeem(code, NEW_PASSWORD).getCode()).isEqualTo("LOGIN_SERVICE_UNAVAILABLE");
        } finally {
            KEYCLOAK.unpause();
        }

        assertThat(redeem(code, NEW_PASSWORD).status()).isEqualTo(204);
    }

    @Test
    void onlyAdminsCreateLinks() {
        for (var browser : List.of(openBrowser().login("mia"), openBrowser().login("dev"))) {
            assertThat(requestLink(browser, username).status()).isEqualTo(403);
        }
        assertThat(requestLink(openBrowser(), username).status()).isIn(401, 403);
        assertThat(requestLink(openBrowser().login("admin"), "nobody-here").getCode())
                .isEqualTo("ACCOUNT_NOT_FOUND");
    }

    @Test
    void onlyThePageOfTheHubCanUseALink() {
        var code = createCode();

        var answer = openBrowser()
                .callApi(
                        "POST",
                        "/api/v1/password-resets/redeem",
                        """
                        {"code":"%s","password":"battery staple"}""".formatted(code),
                        Map.of("Origin", "https://gs-1.play.example.test"));

        assertThat(answer.getCode()).isEqualTo("ORIGIN_NOT_ALLOWED");
        assertThat(check(code).status()).isEqualTo(200);
    }

    /** Somebody may look for an error with more detailed logs. */
    @Test
    @ExtendWith(OutputCaptureExtension.class)
    void neitherLogsNorTheDatabaseContainSecrets(CapturedOutput output) {
        loggingSystem.setLogLevel("org.springframework.web", LogLevel.TRACE);
        String code;
        List<String> rows;
        try {
            code = createCode();
            rows = jdbc.sql("select password_reset::text from user_account.password_reset")
                    .query(String.class)
                    .list();
            assertThat(redeem(code, "very secret horse").status()).isEqualTo(204);
        } finally {
            loggingSystem.setLogLevel("org.springframework.web", null);
        }

        assertThat(output.getAll()).contains("NewPassword[hidden]").doesNotContain("very secret horse", code);
        assertThat(rows).isNotEmpty().noneMatch(row -> row.contains(code));
    }
}
