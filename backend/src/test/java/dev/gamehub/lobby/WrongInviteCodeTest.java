package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import java.time.Duration;
import java.util.Collections;
import org.junit.jupiter.api.Test;

/** Nobody can find a lobby by trying out invite codes. */
class WrongInviteCodeTest extends LobbyTest {

    private static final int ALLOWED_WRONG_CODES = 10;

    private static void tryWrongCodes(Browser player, int times) {
        for (var attempt = 0; attempt < times; attempt++) {
            assertThat(requestToJoin(player, "ABCDEFGH", false).getCode()).isEqualTo("INVITE_CODE_INVALID");
        }
    }

    @Test
    void tooManyWrongCodesStopAPlayerForAMinute() {
        var lobby = createLobby(registerPlayer("mia"), publishGame(4));
        var guesser = registerPlayer("guesser");
        tryWrongCodes(guesser, ALLOWED_WRONG_CODES);

        var answer = requestToJoin(guesser, getInviteCode(lobby), false);

        assertThat(answer.status()).isEqualTo(429);
        assertThat(answer.getCode()).as("otherwise, guessing would still work").isEqualTo("TOO_MANY_ATTEMPTS");
        joinLobby(registerPlayer("jonas"), lobby);
        clock.advance(Duration.ofSeconds(61));
        joinLobby(guesser, lobby);
    }

    @Test
    void correctCodesDoNotCount() {
        var lobby = createLobby(registerPlayer("mia"), publishGame(4));
        var jonas = registerPlayer("jonas");
        for (var attempt = 0; attempt < ALLOWED_WRONG_CODES + 1; attempt++) {
            joinLobby(jonas, lobby);
        }

        tryWrongCodes(jonas, ALLOWED_WRONG_CODES);
        assertThat(requestToJoin(jonas, "ABCDEFGH", false).getCode()).isEqualTo("TOO_MANY_ATTEMPTS");
    }

    @Test
    void aFreshProfileDoesNotGiveNewAttempts() {
        var guesser = registerPlayer("guesser");
        tryWrongCodes(guesser, ALLOWED_WRONG_CODES);

        assertThat(guesser.callApi("DELETE", "/api/v1/me", null).status()).isEqualTo(204);
        guesser.openLogin();

        assertThat(requestToJoin(guesser, "ABCDEFGH", false).getCode()).isEqualTo("TOO_MANY_ATTEMPTS");
    }

    @Test
    void codesTriedAtTheSameTimeAllCount() {
        var guesser = registerPlayer("guesser");

        var statuses = guesser.callInParallel(25, () -> requestToJoin(guesser, "ABCDEFGH", false));

        assertThat(statuses).containsOnly(404, 429);
        assertThat(Collections.frequency(statuses, 404)).isEqualTo(ALLOWED_WRONG_CODES);
    }
}
