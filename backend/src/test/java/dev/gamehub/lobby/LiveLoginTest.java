package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** An open page notices that a login is over, see ADR 020. */
class LiveLoginTest extends LobbyTest {

    private static final int LOGIN_CHECK_DUE = 4000;

    /** Tokens from Keycloak are valid for a minute. Leaves two seconds of it. */
    private static final Duration ALMOST_A_MINUTE = Duration.ofSeconds(58);

    @DynamicPropertySource
    static void connectShortlyDuringAnOutage(DynamicPropertyRegistry registry) {
        registry.add("gamehub.lobby.outage-connection-lifetime", () -> "700ms");
    }

    @AfterEach
    void restoreAccount() {
        KEYCLOAK.setEnabled("jonas", true);
    }

    @Test
    void aConnectionEndsWithItsTokenAndCanBeOpenedAgain() {
        var lobby = createLobby(registerPlayer("mia"), publishGame(4));
        var jonas = openBrowser().login("jonas");
        requestToJoin(jonas, getInviteCode(lobby), true);
        clock.advance(ALMOST_A_MINUTE);

        var start = System.nanoTime();
        var page = LiveLobbyTest.openLobby(jonas, lobby);

        assertThat(page.awaitCloseCode()).isEqualTo(LOGIN_CHECK_DUE);
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(10));
        assertThat(LiveLobbyTest.openLobby(jonas, lobby).getRefusalStatus()).isZero();
    }

    @Test
    void aDisabledAccountLosesItsConnection() {
        var lobby = createLobby(registerPlayer("mia"), publishGame(4));
        var jonas = openBrowser().login("jonas");
        requestToJoin(jonas, getInviteCode(lobby), true);
        clock.advance(ALMOST_A_MINUTE);
        var page = LiveLobbyTest.openLobby(jonas, lobby);

        KEYCLOAK.setEnabled("jonas", false);

        assertThat(page.awaitCloseCode()).isEqualTo(LOGIN_CHECK_DUE);
        assertThat(LiveLobbyTest.openLobby(jonas, lobby).getRefusalStatus()).isEqualTo(401);
    }

    @Test
    void whoeverLogsOutCannotConnectAgain() {
        var lobby = createLobby(registerPlayer("mia"), publishGame(4));
        var jonas = openBrowser().login("jonas");
        requestToJoin(jonas, getInviteCode(lobby), true);
        clock.advance(ALMOST_A_MINUTE);
        var page = LiveLobbyTest.openLobby(jonas, lobby);

        jonas.callApi("POST", "/api/v1/logout", null);

        assertThat(page.awaitCloseCode()).isEqualTo(LOGIN_CHECK_DUE);
        assertThat(LiveLobbyTest.openLobby(jonas, lobby).getRefusalStatus()).isEqualTo(401);
    }

    @Test
    void theLobbyWorksWhileKeycloakDoesNotAnswer() {
        var lobby = createLobby(registerPlayer("mia"), publishGame(4));
        var jonas = openBrowser().login("jonas");
        requestToJoin(jonas, getInviteCode(lobby), true);
        clock.advance(Duration.ofSeconds(61));

        KEYCLOAK.pause();
        try {
            var page = LiveLobbyTest.openLobby(jonas, lobby);
            assertThat(page.getRefusalStatus()).isZero();
            assertThat(page.awaitCloseCode()).isEqualTo(LOGIN_CHECK_DUE);
            assertThat(page.getMessages()).isNotEmpty();
            assertThat(LiveLobbyTest.openLobby(jonas, lobby).getRefusalStatus()).isZero();
        } finally {
            KEYCLOAK.unpause();
        }
        clock.advance(Duration.ofSeconds(11));
        assertThat(jonas.callApi("/api/v1/me").status()).isEqualTo(200);
    }
}
