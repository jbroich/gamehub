package dev.gamehub.orchestrator;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.net.URI;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * What the reconciler relies on, wherever the instances run. Every adapter has to pass these tests, so they do not know
 * anything about Docker or Kubernetes.
 */
public abstract class OrchestratorTest {

    private static final Logger log = LoggerFactory.getLogger(OrchestratorTest.class);

    protected static final int PORT = 8080;
    private static final int MEMORY_MIB = 64;
    private static final Duration PATIENCE = Duration.ofSeconds(60);

    private final List<SessionId> startedSessionIds = new ArrayList<>();

    /** Like after a restart of the hub: it knows nothing about earlier calls. */
    protected abstract GameInstanceOrchestrator createOrchestrator();

    /** Publishes the test game and removes it from the machine that runs the instances. */
    protected abstract PublishedImage publishImage(String tag, Map<String, String> buildArguments);

    /** What a browser gets at this path of the instance, or an empty text if it does not reach it. */
    protected abstract String openPath(InstanceSpec spec, String path);

    /** Stops in the middle of a start, as if the hub had crashed. */
    protected abstract void startIncompletely(InstanceSpec spec);

    /** @param reference with a tag, like in the manifest */
    public record PublishedImage(String reference, String digest) {}

    @AfterEach
    void removeInstances() {
        var orchestrator = createOrchestrator();
        startedSessionIds.forEach(orchestrator::ensureStopped);
    }

    protected InstanceSpec createSpec(PublishedImage image, Map<String, String> additionalVariables) {
        var sessionId = new SessionId(UUID.randomUUID());
        startedSessionIds.add(sessionId);
        var environment = new HashMap<>(additionalVariables);
        environment.put("PORT", String.valueOf(PORT));
        environment.put("GAMEHUB_INSTANCE_TOKEN", "token with = and \"quotes\"");
        return new InstanceSpec(
                sessionId,
                image.reference(),
                image.digest(),
                createPublicAddress(sessionId),
                PORT,
                "/cgi-bin/health",
                250,
                MEMORY_MIB,
                Duration.ofMinutes(5),
                environment);
    }

    protected abstract URI createPublicAddress(SessionId sessionId);

    protected static List<InstanceState> findStates(GameInstanceOrchestrator orchestrator, InstanceSpec spec) {
        return orchestrator.listInstances().stream()
                .filter(instance -> instance.sessionId().equals(spec.sessionId()))
                .map(InstanceSnapshot::state)
                .toList();
    }

    /** Calls it like the reconciler: only starts what is missing or incomplete. */
    protected static void awaitState(
            GameInstanceOrchestrator orchestrator, InstanceSpec spec, InstanceState expectedState) {
        await().atMost(PATIENCE).pollInterval(Duration.ofMillis(200)).untilAsserted(() -> {
            var states = findStates(orchestrator, spec);
            if (states.isEmpty() || states.equals(List.of(InstanceState.INCOMPLETE)))
                startLikeTheReconciler(orchestrator, spec);
            assertThat(states).containsExactly(expectedState);
        });
    }

    /** It only logs a failure and looks at the result in its next run. */
    private static void startLikeTheReconciler(GameInstanceOrchestrator orchestrator, InstanceSpec spec) {
        try {
            orchestrator.ensureStarted(spec);
        } catch (InstanceStartException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            log.info("The start failed: {}", exception.getMessage());
        }
    }

    private Map<String, String> describeInstance(InstanceSpec spec) {
        return openPath(spec, "/cgi-bin/describe")
                .lines()
                .map(line -> line.split("=", 2))
                .filter(parts -> parts.length == 2)
                .collect(Collectors.toMap(parts -> parts[0], parts -> parts[1], (first, second) -> first));
    }

    @Test
    void anInstanceIsReadyOncePlayersCanReachIt() {
        var orchestrator = createOrchestrator();
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of());

        awaitState(orchestrator, spec, InstanceState.READY);

        assertThat(openPath(spec, "/content")).isEqualTo("first\n");
    }

    @Test
    void theInstanceGetsItsVariablesAndTheRestrictionsOfTheContract() {
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of());
        awaitState(createOrchestrator(), spec, InstanceState.READY);

        var description = describeInstance(spec);

        assertThat(description)
                .containsEntry("GAMEHUB_INSTANCE_TOKEN", "token with = and \"quotes\"")
                .containsEntry("PORT", "8080")
                .containsEntry("user", "1000")
                .containsEntry("capabilities", "0000000000000000")
                .containsEntry("no-new-privileges", "1")
                .containsEntry("root-writable", "no")
                .containsEntry("tmp-writable", "yes")
                .containsEntry("memory-limit", String.valueOf(MEMORY_MIB * 1024L * 1024L));
    }

    @Test
    void aRepeatedStartChangesNothing() {
        var orchestrator = createOrchestrator();
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of());
        awaitState(orchestrator, spec, InstanceState.READY);
        var hostname = describeInstance(spec).get("HOSTNAME");

        orchestrator.ensureStarted(spec);
        createOrchestrator().ensureStarted(spec);

        assertThat(findStates(orchestrator, spec)).containsExactly(InstanceState.READY);
        assertThat(describeInstance(spec)).containsEntry("HOSTNAME", hostname);
    }

    @Test
    void anInterruptedStartIsRecognizedAndCompleted() {
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of());
        startIncompletely(spec);
        var orchestrator = createOrchestrator();
        assertThat(findStates(orchestrator, spec)).containsExactly(InstanceState.INCOMPLETE);

        awaitState(orchestrator, spec, InstanceState.READY);
    }

    @Test
    void theHubFindsItsInstancesAfterARestart() {
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of());
        awaitState(createOrchestrator(), spec, InstanceState.READY);

        assertThat(findStates(createOrchestrator(), spec)).containsExactly(InstanceState.READY);
    }

    @Test
    void anInstanceThatIsNotHealthyIsNotReady() {
        var orchestrator = createOrchestrator();
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of("NEVER_READY", "true"));
        awaitState(orchestrator, spec, InstanceState.STARTING);
        await().atMost(PATIENCE)
                .untilAsserted(() -> assertThat(openPath(spec, "/content")).isNotEmpty());

        assertThat(findStates(orchestrator, spec)).containsExactly(InstanceState.STARTING);
    }

    @Test
    void anInstanceThatCrashesHasEndedAndStaysThatWay() {
        var orchestrator = createOrchestrator();
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of());
        awaitState(orchestrator, spec, InstanceState.READY);

        openPath(spec, "/cgi-bin/crash");

        await().atMost(PATIENCE)
                .untilAsserted(() -> assertThat(findStates(orchestrator, spec)).containsExactly(InstanceState.ENDED));
        await().during(Duration.ofSeconds(2))
                .atMost(Duration.ofSeconds(10))
                .untilAsserted(() -> assertThat(findStates(orchestrator, spec)).containsExactly(InstanceState.ENDED));
    }

    /** Trying again would not help, so the players should not have to wait for it. */
    @Test
    void anInstanceThatCannotRunHasEnded() {
        var orchestrator = createOrchestrator();
        var spec = createSpec(publishImage("broken", Map.of("IS_BROKEN", "true")), Map.of());

        awaitState(orchestrator, spec, InstanceState.ENDED);

        assertThat(findStates(createOrchestrator(), spec)).as("after a restart").containsExactly(InstanceState.ENDED);
    }

    @Test
    void aNumericUserMayHaveAGroupWithAName() {
        var spec = createSpec(publishImage("group", Map.of("GAME_USER", "1000:users")), Map.of());

        awaitState(createOrchestrator(), spec, InstanceState.READY);

        assertThat(describeInstance(spec)).containsEntry("user", "1000");
    }

    @Test
    void aStoppedInstanceIsGone() {
        var orchestrator = createOrchestrator();
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of());
        awaitState(orchestrator, spec, InstanceState.READY);

        orchestrator.ensureStopped(spec.sessionId());
        orchestrator.ensureStopped(spec.sessionId());

        await().atMost(PATIENCE)
                .untilAsserted(() -> assertThat(findStates(orchestrator, spec)).isEmpty());
        assertThat(openPath(spec, "/content")).isEmpty();
    }

    /** Somebody may move the tag after the approval. */
    @Test
    void theDigestDecidesWhichImageRuns() {
        var approvedImage = publishImage("2.0.0", Map.of("CONTENT", "approved"));
        publishImage("2.0.0", Map.of("CONTENT", "exchanged"));
        var spec = createSpec(approvedImage, Map.of());

        awaitState(createOrchestrator(), spec, InstanceState.READY);

        assertThat(openPath(spec, "/content")).isEqualTo("approved\n");
    }

    @Test
    void anImageThatDoesNotExistIsReported() {
        var existingImage = publishImage("1.0.0", Map.of());
        var missingImage = new PublishedImage(existingImage.reference(), "sha256:" + "0".repeat(64));
        var orchestrator = createOrchestrator();
        var spec = createSpec(missingImage, Map.of());

        awaitState(orchestrator, spec, InstanceState.IMAGE_UNAVAILABLE);

        orchestrator.ensureStopped(spec.sessionId());
        assertThat(findStates(orchestrator, spec)).isEmpty();
    }

    /** Loading an image may take minutes, and the reconciler takes care of all sessions one after the other. */
    @Test
    void aStartDoesNotWaitForTheImage() {
        var orchestrator = createOrchestrator();
        var spec = createSpec(
                publishImage("3.0.0", Map.of("CONTENT", UUID.randomUUID().toString())), Map.of());
        // Creating a client and the first connection take a moment, which is not what this is about.
        orchestrator.listInstances();

        orchestrator.ensureStarted(spec);

        assertThat(findStates(orchestrator, spec)).as("not ready yet").doesNotContain(InstanceState.READY);
        awaitState(orchestrator, spec, InstanceState.READY);
    }
}
