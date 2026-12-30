package dev.gamehub.session.reconciler;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.orchestrator.GameInstanceOrchestrator;
import dev.gamehub.orchestrator.InstanceSpec;
import dev.gamehub.orchestrator.InstanceStartException;
import dev.gamehub.orchestrator.InstanceStartException.Reason;
import dev.gamehub.orchestrator.InstanceState;
import dev.gamehub.orchestrator.SessionId;
import dev.gamehub.session.GameInstance;
import dev.gamehub.session.SessionTest;
import dev.gamehub.session.lifecycle.SessionLifecycle;
import dev.gamehub.session.reconciler.SimulatedOrchestrator.HubCrash;
import dev.gamehub.support.Browser;
import java.sql.Timestamp;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.JsonNode;

/** Every row of the table in ARCHITECTURE.md 5.2, and what happens if the hub is interrupted. */
@Import(ReconcilerTest.Simulation.class)
// The tests decide when it runs.
@TestPropertySource(properties = "gamehub.reconciler.interval=1d")
class ReconcilerTest extends SessionTest {

    private static final Duration START_LIMIT = Duration.ofSeconds(180);
    private static final Duration HEARTBEAT_LIMIT = Duration.ofSeconds(60);
    private static final Duration JOIN_LIMIT = Duration.ofMinutes(5);
    private static final Duration GRACE_PERIOD = Duration.ofSeconds(60);
    private static final Duration A_MOMENT = Duration.ofSeconds(2);

    @TestConfiguration
    static class Simulation {

        @Bean
        SimulatedOrchestrator simulatedOrchestrator() {
            return new SimulatedOrchestrator();
        }
    }

    @Autowired
    private SimulatedOrchestrator orchestrator;

    @Autowired
    private SessionComparison sessionComparison;

    @Autowired
    private InstanceSpecFactory instanceSpecFactory;

    @Autowired
    private SessionLifecycle lifecycle;

    private Reconciler reconciler;
    private JsonNode lobby;

    @BeforeEach
    void startWithAnEmptyHub() {
        // Other tests share the database and leave sessions behind.
        jdbc.sql("""
                        update session.game_session set resources_released_at = now(),
                            status = case when ended_at is null then 'ABORTED' else status end,
                            end_reason = case when ended_at is null then 'CANCELLED_BY_ADMIN' else end_reason end,
                            ended_at = coalesce(ended_at, now())
                        where resources_released_at is null""").update();
        orchestrator.reset();
        restartHub();
        lobby = createReadyLobby(mia, jonas);
    }

    /** Everything that is only in memory is gone. */
    private void restartHub() {
        reconciler = new Reconciler(
                Optional.<GameInstanceOrchestrator>of(orchestrator),
                sessionComparison,
                instanceSpecFactory,
                lifecycle,
                clock);
    }

    private String startGameWithInstance() {
        var sessionId = startGame(mia, lobby);
        reconciler.reconcile();
        assertThat(orchestrator.findState(sessionId)).contains(InstanceState.STARTING);
        return sessionId;
    }

    private String startReadyGame() {
        var sessionId = startGameWithInstance();
        orchestrator.setState(sessionId, InstanceState.READY);
        reconciler.reconcile();
        assertThat(readStatus()).isEqualTo("RUNNING");
        return sessionId;
    }

    /** Lets time pass while the game sends its heartbeats and the reconciler runs. */
    private void playFor(Duration duration, GameInstance instance) {
        for (var played = Duration.ZERO; played.compareTo(duration) < 0; played = played.plusSeconds(30)) {
            clock.advance(Duration.ofSeconds(30));
            instance.sendHeartbeat();
            reconciler.reconcile();
        }
    }

    private String readStatus() {
        return getSession(mia, lobby).path("status").asString();
    }

    private String readEndReason() {
        return getSession(mia, lobby).path("endReason").asString("");
    }

    private boolean areResourcesReleased(String sessionId) {
        return jdbc.sql("select resources_released_at is not null from session.game_session where id = :sessionId")
                .param("sessionId", UUID.fromString(sessionId))
                .query(Boolean.class)
                .single();
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void onlyAnInstanceWithAPrivateImageUsesTheLogin(boolean isPrivate) {
        jdbc.sql("update registry.game_version set private_image = :isPrivate where image_reference like :images")
                .param("isPrivate", isPrivate)
                .param("images", "%/" + slug + ":%")
                .update();

        var sessionId = startGameWithInstance();

        assertThat(orchestrator.findStarts(sessionId))
                .singleElement()
                .extracting(InstanceSpec::hasPrivateImage)
                .isEqualTo(isPrivate);
    }

    @Test
    void aNewSessionGetsItsInstanceOnce() {
        var sessionId = startGameWithInstance();

        reconciler.reconcile();
        reconciler.reconcile();

        assertThat(readStatus()).isEqualTo("STARTING");
        assertThat(orchestrator.findStarts(sessionId)).hasSize(1);
    }

    @Test
    void theInstanceIsWhatTheAdminApprovedAndKnowsWhatTheContractPromises() {
        var sessionId = startGameWithInstance();

        var spec = orchestrator.findStarts(sessionId).getFirst();
        assertThat(spec.sessionId().toInstanceName()).isEqualTo("gs-" + sessionId.replace("-", ""));
        assertThat(spec.imageReference()).endsWith("/dev/" + slug + ":1.0.0");
        assertThat(spec.imageDigest()).startsWith("sha256:");
        assertThat(spec.port()).isEqualTo(8080);
        assertThat(spec.maxLifetime()).isGreaterThan(START_LIMIT).isLessThan(Duration.ofHours(5));
        assertThat(spec.environment())
                .containsOnlyKeys(
                        "PORT",
                        "GAMEHUB_API_URL",
                        "GAMEHUB_INSTANCE_TOKEN",
                        "GAMEHUB_SESSION_ID",
                        "GAMEHUB_PUBLIC_URL",
                        "GAMEHUB_RETURN_URL")
                .containsEntry("PORT", "8080")
                .containsEntry("GAMEHUB_API_URL", "http://hub.test:8081/game-api/v1")
                .containsEntry("GAMEHUB_INSTANCE_TOKEN", createInstanceToken(sessionId))
                .containsEntry("GAMEHUB_SESSION_ID", sessionId)
                .containsEntry("GAMEHUB_PUBLIC_URL", "http://" + slug + ".play.localhost:8088")
                .containsEntry("GAMEHUB_RETURN_URL", Browser.HUB + "/lobby");
        assertThat(spec.toString()).doesNotContain(createInstanceToken(sessionId));
    }

    /** Browsers remember for each address whether a page may use the microphone, and what a game stored. */
    @Test
    void theNextSessionOfAGameHasTheSameAddress() {
        var firstSessionId = startReadyGame();
        requestCancel(mia, firstSessionId);
        clock.advance(GRACE_PERIOD.plus(A_MOMENT));
        reconciler.reconcile();
        reconciler.reconcile();
        assertThat(areResourcesReleased(firstSessionId)).isTrue();

        assertThat(setReady(jonas, lobby, true).status()).isEqualTo(204);
        var secondSessionId = startGameWithInstance();

        assertThat(findPublicAddress(secondSessionId)).isEqualTo(findPublicAddress(firstSessionId));
    }

    @Test
    void anAddressIsOnlyFreeOnceTheInstanceIsGone() {
        var firstSessionId = startReadyGame();
        requestCancel(mia, firstSessionId);
        assertThat(orchestrator.findState(firstSessionId)).contains(InstanceState.READY);

        assertThat(setReady(jonas, lobby, true).status()).isEqualTo(204);
        var secondSessionId = startGameWithInstance();

        assertThat(findPublicAddress(firstSessionId)).isEqualTo("http://" + slug + ".play.localhost:8088");
        assertThat(findPublicAddress(secondSessionId)).isEqualTo("http://" + slug + "--2.play.localhost:8088");
    }

    private String findPublicAddress(String sessionId) {
        return orchestrator.findStarts(sessionId).getFirst().publicAddress().toString();
    }

    @Test
    void anInterruptedStartIsCompleted() {
        var sessionId = startGameWithInstance();
        orchestrator.setState(sessionId, InstanceState.INCOMPLETE);

        reconciler.reconcile();

        assertThat(orchestrator.findState(sessionId)).contains(InstanceState.STARTING);
    }

    @Test
    void playersCanEnterOnceTheInstanceIsReady() {
        var sessionId = startReadyGame();

        assertThat(requestEntry(jonas, sessionId).status()).isEqualTo(200);
    }

    @ParameterizedTest
    @CsvSource({"ENDED, INSTANCE_CRASHED", "IMAGE_UNAVAILABLE, IMAGE_UNAVAILABLE"})
    void anInstanceThatFailsToStartEndsTheSession(InstanceState state, String endReason) {
        var sessionId = startGameWithInstance();
        orchestrator.setState(sessionId, state);

        reconciler.reconcile();

        assertThat(readStatus()).isEqualTo("FAILED");
        assertThat(readEndReason()).isEqualTo(endReason);
        reconciler.reconcile();
        assertThat(orchestrator.findState(sessionId))
                .as("nobody was in it, so it goes right away")
                .isEmpty();
    }

    @ParameterizedTest
    @EnumSource(Reason.class)
    void aStartThatIsPointlessEndsTheSession(Reason reason) {
        startGame(mia, lobby);
        orchestrator.reset();
        var refusingOrchestrator = new SimulatedOrchestrator() {
            @Override
            public void ensureStarted(InstanceSpec spec) {
                throw new InstanceStartException(reason, "refused");
            }
        };
        new Reconciler(Optional.of(refusingOrchestrator), sessionComparison, instanceSpecFactory, lifecycle, clock)
                .reconcile();

        assertThat(readStatus()).isEqualTo("FAILED");
        assertThat(readEndReason()).isEqualTo(reason.name());
        assertThat(getLobby(mia, lobby).path("status").asString()).isEqualTo("OPEN");
    }

    @Test
    void aStartThatTakesTooLongFails() {
        startGameWithInstance();
        clock.advance(START_LIMIT.minus(Duration.ofSeconds(10)));
        reconciler.reconcile();
        assertThat(readStatus()).isEqualTo("STARTING");

        clock.advance(Duration.ofSeconds(11));
        reconciler.reconcile();

        assertThat(readStatus()).isEqualTo("FAILED");
        assertThat(readEndReason()).isEqualTo("START_TIMEOUT");
    }

    @ParameterizedTest
    @ValueSource(strings = {"GONE", "ENDED", "INCOMPLETE"})
    void aRunningGameThatCrashesIsNeverStartedAgain(String state) {
        var sessionId = startReadyGame();
        if (state.equals("GONE")) orchestrator.loseInstance(sessionId);
        else orchestrator.setState(sessionId, InstanceState.valueOf(state));

        reconciler.reconcile();
        clock.advance(GRACE_PERIOD.plus(A_MOMENT));
        reconciler.reconcile();
        reconciler.reconcile();

        assertThat(readStatus()).isEqualTo("ABORTED");
        assertThat(readEndReason()).isEqualTo("INSTANCE_CRASHED");
        assertThat(orchestrator.findStarts(sessionId)).hasSize(1);
        assertThat(orchestrator.findState(sessionId)).isEmpty();
    }

    @Test
    void aGameThatStaysSilentIsAborted() {
        var sessionId = startReadyGame();
        clock.advance(HEARTBEAT_LIMIT.minusSeconds(10));
        connectInstance(sessionId).sendHeartbeat();
        clock.advance(HEARTBEAT_LIMIT.minusSeconds(10));
        reconciler.reconcile();
        assertThat(readStatus()).isEqualTo("RUNNING");

        clock.advance(Duration.ofSeconds(11));
        reconciler.reconcile();

        assertThat(readStatus()).isEqualTo("ABORTED");
        assertThat(readEndReason()).isEqualTo("HEARTBEAT_LOST");
    }

    @Test
    void aGameThatNobodyOpensIsAborted() {
        var instance = connectInstance(startReadyGame());

        playFor(JOIN_LIMIT.minusSeconds(60), instance);
        assertThat(readStatus()).isEqualTo("RUNNING");
        playFor(Duration.ofSeconds(90), instance);

        assertThat(readEndReason()).isEqualTo("NOBODY_JOINED");
    }

    @Test
    void aGameThatTakesTooLongIsAborted() {
        var sessionId = startReadyGame();
        var instance = connectInstance(sessionId);
        instance.redeem(requestCode(jonas, sessionId));
        playFor(JOIN_LIMIT.plusSeconds(60), instance);
        assertThat(readStatus()).as("one player is enough").isEqualTo("RUNNING");

        jdbc.sql("update session.game_session set deadline_at = :deadline where id = :sessionId")
                .param("deadline", Timestamp.from(clock.instant().plusSeconds(20)))
                .param("sessionId", UUID.fromString(sessionId))
                .update();
        reconciler.reconcile();
        assertThat(readStatus()).isEqualTo("RUNNING");
        clock.advance(Duration.ofSeconds(21));
        reconciler.reconcile();

        assertThat(readEndReason()).isEqualTo("MAX_DURATION_REACHED");
    }

    @Test
    void theInstanceStaysForTheFinalScreenAndThenGoes() {
        var sessionId = startReadyGame();
        var instance = connectInstance(sessionId);
        instance.submitResult(createResult(instance));

        clock.advance(GRACE_PERIOD.minusSeconds(10));
        reconciler.reconcile();
        assertThat(orchestrator.findState(sessionId)).contains(InstanceState.READY);
        clock.advance(Duration.ofSeconds(11));
        reconciler.reconcile();

        assertThat(orchestrator.findState(sessionId)).isEmpty();
        assertThat(areResourcesReleased(sessionId)).as("not checked yet").isFalse();
        reconciler.reconcile();
        assertThat(areResourcesReleased(sessionId)).isTrue();
        assertThat(readStatus()).isEqualTo("COMPLETED");
    }

    @Test
    void aGameThatIsCancelledWhileStartingLeavesNothingBehind() {
        var sessionId = startGameWithInstance();
        requestCancel(mia, sessionId);

        reconciler.reconcile();
        reconciler.reconcile();

        assertThat(orchestrator.findState(sessionId)).isEmpty();
        assertThat(areResourcesReleased(sessionId)).isTrue();
        assertThat(readEndReason()).isEqualTo("CANCELLED_BY_HOST");
    }

    @Test
    void anUnknownInstanceIsRemoved() {
        var forgottenSessionId = UUID.randomUUID().toString();
        orchestrator.setState(forgottenSessionId, InstanceState.READY);
        var sessionId = startReadyGame();

        reconciler.reconcile();

        assertThat(orchestrator.findState(forgottenSessionId)).isEmpty();
        assertThat(orchestrator.findState(sessionId)).contains(InstanceState.READY);
    }

    /** Not knowing how the instances are doing is something else than knowing that they are gone. */
    @Test
    void anOrchestratorThatDoesNotAnswerEndsNoSession() {
        var sessionId = startReadyGame();
        var instance = connectInstance(sessionId);
        instance.redeem(requestCode(jonas, sessionId));
        orchestrator.failWith(new IllegalStateException("not available"));

        playFor(Duration.ofMinutes(3), instance);
        assertThat(readStatus()).isEqualTo("RUNNING");
        orchestrator.work();
        reconciler.reconcile();

        assertThat(readStatus()).isEqualTo("RUNNING");
    }

    /** The limits do not depend on the instance, and players should not wait for the end of an outage. */
    @Test
    void timeLimitsAlsoApplyWhileTheOrchestratorDoesNotAnswer() {
        orchestrator.failWith(new IllegalStateException("not available"));
        startGame(mia, lobby);
        reconciler.reconcile();
        assertThat(readStatus()).isEqualTo("STARTING");
        clock.advance(START_LIMIT.plus(A_MOMENT));
        reconciler.reconcile();
        assertThat(readEndReason()).isEqualTo("START_TIMEOUT");

        orchestrator.work();
        setReady(jonas, lobby, true);
        startReadyGame();
        orchestrator.failWith(new IllegalStateException("not available"));
        clock.advance(HEARTBEAT_LIMIT.plus(A_MOMENT));
        reconciler.reconcile();
        assertThat(readEndReason()).isEqualTo("HEARTBEAT_LOST");
    }

    /** The first one in the list cannot be stopped. */
    @Test
    void oneBrokenInstanceDoesNotKeepTheOthersWaiting() {
        var brokenSessionId = startGameWithInstance();
        requestCancel(mia, brokenSessionId);
        setReady(jonas, lobby, true);
        var nextSessionId = startGame(mia, lobby);
        var stubbornOrchestrator = new SimulatedOrchestrator() {
            @Override
            public void ensureStopped(SessionId sessionId) {
                throw new IllegalStateException("cannot be stopped");
            }
        };
        stubbornOrchestrator.setState(brokenSessionId, InstanceState.READY);

        new Reconciler(Optional.of(stubbornOrchestrator), sessionComparison, instanceSpecFactory, lifecycle, clock)
                .reconcile();

        assertThat(stubbornOrchestrator.findState(nextSessionId)).contains(InstanceState.STARTING);
        assertThat(areResourcesReleased(brokenSessionId)).isFalse();
    }

    @Test
    void aRestartOfTheHubAbortsNoRunningSession() {
        var sessionId = startReadyGame();
        var instance = connectInstance(sessionId);
        // Longer than every limit, also than the longest game.
        clock.advance(Duration.ofHours(5));

        restartHub();
        reconciler.reconcile();
        assertThat(readStatus()).isEqualTo("RUNNING");
        clock.advance(HEARTBEAT_LIMIT.minusSeconds(5));
        reconciler.reconcile();
        assertThat(readStatus()).as("there is time to deliver the result").isEqualTo("RUNNING");

        assertThat(instance.submitResult(createResult(instance)).status()).isEqualTo(200);
        assertThat(readStatus()).isEqualTo("COMPLETED");
    }

    /** Games cannot reach the hub before its web server has started, and the first run comes after that. */
    @Test
    void aSlowRestartGivesGamesTheSameTime() {
        startReadyGame();

        restartHub();
        clock.advance(HEARTBEAT_LIMIT.multipliedBy(2));
        reconciler.reconcile();
        clock.advance(HEARTBEAT_LIMIT.minusSeconds(5));
        reconciler.reconcile();

        assertThat(readStatus()).isEqualTo("RUNNING");
    }

    @Test
    void aGameThatDiedDuringTheRestartIsNoticedAfterwards() {
        startReadyGame();
        restartHub();
        reconciler.reconcile();

        clock.advance(HEARTBEAT_LIMIT.plus(A_MOMENT));
        reconciler.reconcile();

        assertThat(readEndReason()).isEqualTo("HEARTBEAT_LOST");
    }

    @Test
    void aGameThatGotReadyDuringTheRestartStarts() {
        var sessionId = startGameWithInstance();
        clock.advance(START_LIMIT.multipliedBy(2));
        orchestrator.setState(sessionId, InstanceState.READY);

        restartHub();
        reconciler.reconcile();

        assertThat(readStatus()).isEqualTo("RUNNING");
    }

    /** Plays a whole session again and again. Each time, the hub crashes one step later. */
    @Test
    void aCrashAfterAnyStepLeavesNothingBehind() {
        var crashCount = 0;
        for (var step = 1; ; step++) {
            orchestrator.crashHubAfter(step);
            var sessionId = startGame(mia, lobby);
            reconcileThroughCrash();
            reconcileThroughCrash();
            assertThat(orchestrator.findState(sessionId)).contains(InstanceState.STARTING);

            orchestrator.setState(sessionId, InstanceState.READY);
            reconcileThroughCrash();
            reconcileThroughCrash();
            var instance = connectInstance(sessionId);
            assertThat(instance.submitResult(createResult(instance)).status()).isEqualTo(200);

            clock.advance(GRACE_PERIOD.plus(A_MOMENT));
            for (var run = 0; run < 4; run++) reconcileThroughCrash();

            assertThat(orchestrator.findState(sessionId))
                    .as("crash after step " + step)
                    .isEmpty();
            assertThat(areResourcesReleased(sessionId))
                    .as("crash after step " + step)
                    .isTrue();
            assertThat(orchestrator.findStarts(sessionId))
                    .as("crash after step " + step)
                    .hasSize(1);
            assertThat(readStatus()).isEqualTo("COMPLETED");
            if (!orchestrator.hasCrashedHub()) break;
            crashCount++;
            setReady(jonas, lobby, true);
        }
        // Three calls that change or read something, each with two steps, happen several times.
        assertThat(crashCount).isGreaterThan(10);
    }

    private void reconcileThroughCrash() {
        try {
            reconciler.reconcile();
        } catch (HubCrash crash) {
            restartHub();
        }
    }
}
