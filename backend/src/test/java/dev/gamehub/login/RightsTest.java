package dev.gamehub.login;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.reset;

import dev.gamehub.support.Browser;
import dev.gamehub.support.HubTest;
import java.time.Duration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtDecoderFactory;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

/** Changes in Keycloak take effect after one minute at most, see ADR 018. */
class RightsTest extends HubTest {

    private static final Duration TOKEN_LIFETIME = Duration.ofSeconds(61);

    @MockitoSpyBean
    private JwtDecoderFactory<ClientRegistration> tokenDecoders;

    @AfterEach
    void restoreKeycloak() {
        reset(tokenDecoders);
        KEYCLOAK.setEnabled("dev", true);
        KEYCLOAK.grantRole("dev", "DEVELOPER");
    }

    @Test
    void aRevokedRoleIsGoneWithoutLoggingInAgain() {
        var dev = openBrowser().login("dev");
        assertThat(readRoles(dev)).contains("DEVELOPER");

        KEYCLOAK.revokeRole("dev", "DEVELOPER");
        clock.advance(TOKEN_LIFETIME);

        assertThat(readRoles(dev)).isEqualTo("[\"PLAYER\"]");
        // Also stored, not only valid for that one request.
        assertThat(readRoles(dev)).isEqualTo("[\"PLAYER\"]");
    }

    @Test
    void aGrantedRoleWorksWithoutLoggingInAgain() {
        KEYCLOAK.revokeRole("dev", "DEVELOPER");
        var dev = openBrowser().login("dev");
        assertThat(readRoles(dev)).isEqualTo("[\"PLAYER\"]");

        KEYCLOAK.grantRole("dev", "DEVELOPER");
        clock.advance(TOKEN_LIFETIME);

        assertThat(readRoles(dev)).contains("DEVELOPER");
    }

    @Test
    void aDisabledAccountIsLoggedOut() {
        var dev = openBrowser().login("dev");

        KEYCLOAK.setEnabled("dev", false);
        clock.advance(TOKEN_LIFETIME);

        assertThat(dev.callApi("/api/v1/me").status()).isEqualTo(401);
        KEYCLOAK.setEnabled("dev", true);
        assertThat(dev.callApi("/api/v1/me").status()).as("stays logged out").isEqualTo(401);
    }

    @Test
    void requestsAtTheSameTimeAllSucceedWhenTheTokenExpires() {
        var dev = openBrowser().login("dev");
        clock.advance(TOKEN_LIFETIME);

        var answers = dev.callApiInParallel("/api/v1/me", 8);

        assertThat(answers).containsOnly(200);
    }

    @Test
    void anOutageOfKeycloakChangesNothingUntilItIsBack() {
        var dev = openBrowser().login("dev");
        KEYCLOAK.revokeRole("dev", "DEVELOPER");
        clock.advance(TOKEN_LIFETIME);

        KEYCLOAK.pause();
        try {
            assertThat(readRoles(dev)).contains("DEVELOPER");
            // Only the first request waits for the answer that does not come.
            var start = System.nanoTime();
            assertThat(readRoles(dev)).contains("DEVELOPER");
            assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(1));
        } finally {
            KEYCLOAK.unpause();
        }

        clock.advance(Duration.ofSeconds(11));
        assertThat(readRoles(dev)).isEqualTo("[\"PLAYER\"]");
    }

    /** Keycloak issues a token, but the hub cannot get the keys to check it. */
    @Test
    void missingKeysAreAnOutageAndNoRefusal() {
        var dev = openBrowser().login("dev");
        clock.advance(TOKEN_LIFETIME);
        JwtDecoder unavailable = token -> {
            throw new JwtException("Couldn't retrieve remote JWK set");
        };
        doReturn(unavailable).when(tokenDecoders).createDecoder(any());

        assertThat(readRoles(dev)).contains("DEVELOPER");

        reset(tokenDecoders);
        clock.advance(Duration.ofSeconds(11));
        assertThat(readRoles(dev)).contains("DEVELOPER");
    }

    /** A token that is really wrong must not extend a login. */
    @Test
    void anInvalidTokenEndsTheLogin() {
        var dev = openBrowser().login("dev");
        clock.advance(TOKEN_LIFETIME);
        JwtDecoder rejecting = token -> {
            throw new BadJwtException("Signed JWT rejected: Invalid signature");
        };
        doReturn(rejecting).when(tokenDecoders).createDecoder(any());

        assertThat(dev.callApi("/api/v1/me").status()).isEqualTo(401);
    }

    private static String readRoles(Browser browser) {
        var me = browser.callApi("/api/v1/me");
        assertThat(me.status()).isEqualTo(200);
        return me.parseJson().path("roles").toString();
    }
}
