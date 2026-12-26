package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import org.junit.jupiter.api.Test;

class InactivityTest extends LobbyTest {

    private static final Duration INACTIVITY_LIMIT = Duration.ofHours(2);
    private static final Duration PATIENCE = Duration.ofSeconds(10);

    @Test
    void onlyALobbyWithoutActivityIsClosed() {
        var game = publishGame(4);
        var mia = registerPlayer("mia");
        var forgottenLobby = createLobby(mia, game);
        var jonas = registerPlayer("jonas");
        var activeLobby = createLobby(jonas, game);
        var lea = registerPlayer("lea");
        var runningLobby = createLobby(lea, game);
        setInGame(runningLobby);

        clock.advance(INACTIVITY_LIMIT.minusMinutes(5));
        setReady(jonas, activeLobby, true);
        assertThat(findCurrentLobbyId(mia)).as("looking is no activity").isEqualTo(getId(forgottenLobby));
        clock.advance(Duration.ofMinutes(6));

        await().atMost(PATIENCE)
                .untilAsserted(() -> assertThat(findCurrentLobbyId(mia)).isEmpty());
        assertThat(requestToJoin(mia, getInviteCode(forgottenLobby), false).getCode())
                .isEqualTo("INVITE_CODE_INVALID");
        assertThat(findCurrentLobbyId(jonas)).isEqualTo(getId(activeLobby));
        assertThat(findCurrentLobbyId(lea)).as("a game may take longer").isEqualTo(getId(runningLobby));
    }
}
