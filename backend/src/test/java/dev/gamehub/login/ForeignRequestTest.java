package dev.gamehub.login;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.HubTest;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** Games share the parent domain with the hub, so browsers send the cookie with their requests. */
class ForeignRequestTest extends HubTest {

    private static final String CHANGE = "{\"displayName\":\"Hacked\"}";

    private Browser mia;
    private Map<String, String> headers;

    @BeforeEach
    void login() {
        mia = browser().login("mia");
        var csrf = mia.api("/api/v1/me").json().path("csrf");
        headers = new HashMap<>(Map.of(
                "Origin",
                Browser.HUB,
                csrf.path("headerName").asString(),
                csrf.path("token").asString()));
    }

    private Browser.Page change() {
        return mia.api("PATCH", "/api/v1/me", CHANGE, headers);
    }

    private void nothingChanged() {
        assertThat(mia.api("/api/v1/me").json().path("displayName").asString()).isNotEqualTo("Hacked");
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "http://gs-1.play.localhost:8088",
                "http://localhost:5174",
                "https://localhost:5173",
                "http://localhost:5173.example.com",
                "null"
            })
    void aForeignOriginIsRejectedEvenWithTheRightToken(String origin) {
        headers.put("Origin", origin);

        assertThat(change().status()).isEqualTo(403);
        assertThat(change().code()).isEqualTo("ORIGIN_NOT_ALLOWED");
        nothingChanged();
    }

    @Test
    void aMissingOriginIsRejected() {
        headers.remove("Origin");

        assertThat(change().code()).isEqualTo("ORIGIN_NOT_ALLOWED");
    }

    @Test
    void aMissingTokenIsRejected() {
        headers.keySet().removeIf(name -> !name.equals("Origin"));

        assertThat(change().status()).isEqualTo(403);
        assertThat(change().code()).isEqualTo("CSRF_TOKEN_INVALID");
        nothingChanged();
    }

    @Test
    void theTokenOfAnotherSessionIsRejected() {
        var other = browser().login("jonas").api("/api/v1/me").json().path("csrf");
        headers.put(other.path("headerName").asString(), other.path("token").asString());

        assertThat(change().code()).isEqualTo("CSRF_TOKEN_INVALID");
    }

    @Test
    void logoutIsProtectedAsWell() {
        assertThat(mia.api("POST", "/api/v1/logout", null, Map.of("Origin", Browser.HUB))
                        .code())
                .isEqualTo("CSRF_TOKEN_INVALID");
        assertThat(mia.api("/api/v1/me").status()).isEqualTo(200);
    }

    @Test
    void noOtherOriginMayReadAnswers() {
        var answer = mia.api("GET", "/api/v1/me", null, Map.of("Origin", "http://gs-1.play.localhost:8088"));

        assertThat(answer.response().headers().map()).doesNotContainKey("access-control-allow-origin");
    }

    @Test
    void theHubCannotBeEmbedded() {
        assertThat(mia.api("/api/v1/me").response().headers().firstValue("Content-Security-Policy"))
                .hasValueSatisfying(policy -> assertThat(policy).contains("frame-ancestors 'none'"));
    }
}
