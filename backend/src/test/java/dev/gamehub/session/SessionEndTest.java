package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** What the end of a session means for its lobby. */
class SessionEndTest extends SessionTest {

    private static final Duration INACTIVITY_LIMIT = Duration.ofHours(2);
    private static final Duration PATIENCE = Duration.ofSeconds(10);

    @Test
    void theLobbyOpensAndNobodyIsReadyAnymore() {
        var lobby = createReadyLobby(mia, jonas);
        var instance = connectInstance(startRunningGame(mia, lobby));
        var revisionBefore = getLobby(jonas, lobby).path("revision").asLong();

        instance.submitResult(createResult(instance));

        var openLobby = getLobby(jonas, lobby);
        assertThat(openLobby.path("status").asString()).isEqualTo("OPEN");
        assertThat(findOwnMember(openLobby).path("ready").asBoolean(true)).isFalse();
        assertThat(openLobby.path("revision").asLong()).isGreaterThan(revisionBefore);
        assertThat(requestStart(mia, lobby).getCode()).isEqualTo("LOBBY_NOT_READY");
    }

    @Test
    void theLobbyShowsTheLastResultUntilTheNextStart() {
        var lobby = createReadyLobby(mia, jonas);
        var firstInstance = connectInstance(startRunningGame(mia, lobby));
        var firstPlayerId = firstInstance.findHostPlayerId();
        firstInstance.submitResult(createResult(firstInstance));
        changeGame(mia, lobby, slug);
        setReady(jonas, lobby, true);
        assertThat(getSession(mia, lobby).path("results")).hasSize(2);

        var secondSessionId = startRunningGame(mia, lobby);

        assertThat(getId(getSession(mia, lobby))).isEqualTo(secondSessionId);
        assertThat(getSession(mia, lobby).path("results")).isEmpty();
        assertThat(connectInstance(secondSessionId).findHostPlayerId())
                .as("games cannot recognize anyone")
                .isNotEqualTo(firstPlayerId);
    }

    /** A long game must not count as inactivity, or the lobby would close before anyone sees the result. */
    @Test
    void theEndCountsAsActivity() {
        var lobby = createReadyLobby(mia, jonas);
        var instance = connectInstance(startRunningGame(mia, lobby));
        var lea = registerPlayer("lea");
        clock.advance(INACTIVITY_LIMIT.plusMinutes(30));
        createLobby(lea, slug);

        instance.submitResult(createResult(instance));
        clock.advance(INACTIVITY_LIMIT.minusMinutes(1));
        setReady(lea, lea.callApi("/api/v1/me/lobby").parseJson(), true);
        assertThat(getLobby(mia, lobby).path("status").asString()).isEqualTo("OPEN");

        clock.advance(Duration.ofMinutes(2));
        await().atMost(PATIENCE)
                .untilAsserted(() -> assertThat(findCurrentLobbyId(mia)).isEmpty());
        assertThat(findCurrentLobbyId(lea)).isNotEmpty();
    }

    @Test
    void aSessionEndsProperlyWithoutItsLobby() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        var instance = connectInstance(sessionId);
        leaveLobby(mia, lobby);
        leaveLobby(jonas, lobby);
        assertThat(requestToJoin(mia, getInviteCode(lobby), false).getCode()).isEqualTo("INVITE_CODE_INVALID");

        assertThat(instance.sendHeartbeat().body()).contains("CONTINUE");
        assertThat(instance.redeem(requestCode(jonas, sessionId)).status()).isEqualTo(200);
        assertThat(instance.submitResult(createResult(instance)).status()).isEqualTo(200);

        assertThat(instance.sendHeartbeat().body()).contains("SHUTDOWN");
        assertThat(requestToJoin(mia, getInviteCode(lobby), false).getCode())
                .as("a closed lobby stays closed")
                .isEqualTo("INVITE_CODE_INVALID");
    }

    /** Nothing in the hub calls these transitions yet, that is part of work package 4.2. */
    @ParameterizedTest
    @CsvSource({
        "false, CAPACITY_EXHAUSTED, FAILED",
        "false, START_TIMEOUT, FAILED",
        "true, INSTANCE_CRASHED, ABORTED",
        "true, HEARTBEAT_LOST, ABORTED",
        "true, NOBODY_JOINED, ABORTED"
    })
    void everyOtherEndOpensTheLobbyAsWell(boolean isRunning, EndReason reason, String expectedStatus) {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = UUID.fromString(isRunning ? startRunningGame(mia, lobby) : startGame(mia, lobby));

        for (var attempt = 0; attempt < 2; attempt++) {
            if (isRunning) sessionLifecycle.abortSession(sessionId, reason);
            else sessionLifecycle.failSession(sessionId, reason);
        }

        var openLobby = getLobby(jonas, lobby);
        assertThat(openLobby.path("status").asString()).isEqualTo("OPEN");
        assertThat(openLobby.path("session").path("status").asString()).isEqualTo(expectedStatus);
        assertThat(openLobby.path("session").path("endReason").asString()).isEqualTo(reason.name());
        setReady(jonas, lobby, true);
        assertThat(startGame(mia, lobby)).isNotEqualTo(sessionId.toString());
    }
}
