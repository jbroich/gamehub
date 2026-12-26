package dev.gamehub.login;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.HubTest;
import java.time.Duration;
import java.util.Map;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

/** Changes in Keycloak take effect after one minute at most, see ADR 018. */
class RightsTest extends HubTest {

    private static final Duration TOKEN_LIFETIME = Duration.ofSeconds(61);

    @AfterEach
    void restoreKeycloak() {
        KEYCLOAK.setEnabled("dev", true);
        KEYCLOAK.grantRole("dev", "DEVELOPER");
    }

    @Test
    void aRevokedRoleIsGoneWithoutLoggingInAgain() {
        var dev = browser().login("dev");
        assertThat(roles(dev)).contains("DEVELOPER");

        KEYCLOAK.revokeRole("dev", "DEVELOPER");
        clock.advance(TOKEN_LIFETIME);

        assertThat(roles(dev)).isEqualTo("[\"PLAYER\"]");
        // Also stored, not only valid for that one request.
        assertThat(roles(dev)).isEqualTo("[\"PLAYER\"]");
    }

    @Test
    void aGrantedRoleWorksWithoutLoggingInAgain() {
        KEYCLOAK.revokeRole("dev", "DEVELOPER");
        var dev = browser().login("dev");
        assertThat(roles(dev)).isEqualTo("[\"PLAYER\"]");

        KEYCLOAK.grantRole("dev", "DEVELOPER");
        clock.advance(TOKEN_LIFETIME);

        assertThat(roles(dev)).contains("DEVELOPER");
    }

    @Test
    void aDisabledAccountIsLoggedOut() {
        var dev = browser().login("dev");

        KEYCLOAK.setEnabled("dev", false);
        clock.advance(TOKEN_LIFETIME);

        assertThat(dev.api("/api/v1/me").status()).isEqualTo(401);
        KEYCLOAK.setEnabled("dev", true);
        assertThat(dev.api("/api/v1/me").status()).as("stays logged out").isEqualTo(401);
    }

    @Test
    void requestsAtTheSameTimeAllSucceedWhenTheTokenExpires() {
        var dev = browser().login("dev");
        clock.advance(TOKEN_LIFETIME);

        var answers = IntStream.range(0, 8)
                .parallel()
                .mapToObj(i -> dev.api("GET", "/api/v1/me", null, Map.of()))
                .map(Browser.Page::status);

        assertThat(answers).containsOnly(200);
    }

    @Test
    void anOutageOfKeycloakChangesNothingUntilItIsBack() {
        var dev = browser().login("dev");
        KEYCLOAK.revokeRole("dev", "DEVELOPER");
        clock.advance(TOKEN_LIFETIME);

        KEYCLOAK.pause();
        try {
            assertThat(roles(dev)).contains("DEVELOPER");
            // Only the first request waits for the answer that does not come.
            var start = System.nanoTime();
            assertThat(roles(dev)).contains("DEVELOPER");
            assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(1));
        } finally {
            KEYCLOAK.unpause();
        }

        clock.advance(Duration.ofSeconds(11));
        assertThat(roles(dev)).isEqualTo("[\"PLAYER\"]");
    }

    private static String roles(Browser browser) {
        var me = browser.api("/api/v1/me");
        assertThat(me.status()).isEqualTo(200);
        return me.json().path("roles").toString();
    }
}
