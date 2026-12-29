package dev.gamehub.orchestrator.kubernetes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import dev.gamehub.orchestrator.InstanceSpec;
import dev.gamehub.orchestrator.InstanceStartException;
import dev.gamehub.orchestrator.InstanceState;
import dev.gamehub.orchestrator.OrchestratorTest;
import dev.gamehub.orchestrator.adapter.ReachabilityCheck;
import dev.gamehub.support.ImageRegistryContainer;
import io.fabric8.kubernetes.api.model.HasMetadata;
import io.fabric8.kubernetes.api.model.Quantity;
import io.fabric8.kubernetes.client.Config;
import io.fabric8.kubernetes.client.ConfigBuilder;
import io.fabric8.kubernetes.client.KubernetesClient;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.Network;
import org.testcontainers.lifecycle.Startables;

class KubernetesOrchestratorTest extends OrchestratorTest {

    private static final String NAMESPACE = "games";
    private static final String NAMESPACE_FOR_ONE_GAME = "games-for-one";
    private static final String NAMESPACE_WITHOUT_RULES = "games-without-rules";
    private static final Duration PATIENCE = Duration.ofSeconds(60);

    private static final Network NETWORK = Network.newNetwork();
    private static final ImageRegistryContainer IMAGE_REGISTRY =
            new ImageRegistryContainer().withNetwork(NETWORK).withNetworkAliases("image-registry");
    private static final ImageRegistryContainer PRIVATE_IMAGE_REGISTRY = new ImageRegistryContainer()
            .withLogin(REGISTRY_USERNAME, REGISTRY_PASSWORD)
            .withNetwork(NETWORK)
            .withNetworkAliases("private-image-registry");
    private static final String PULL_SECRET_NAME = "game-images";

    private static GameCluster cluster;
    private static KubernetesClient adminClient;

    @BeforeAll
    static void startEnvironment() {
        Startables.deepStart(IMAGE_REGISTRY, PRIVATE_IMAGE_REGISTRY).join();
        cluster = new GameCluster(
                Map.of("image-registry", IMAGE_REGISTRY, "private-image-registry", PRIVATE_IMAGE_REGISTRY), NETWORK);
        cluster.start();
        adminClient = cluster.createAdminClient();
        cluster.createGamesNamespace(adminClient, NAMESPACE, Map.of());
        cluster.lockInstances(adminClient, NAMESPACE);
        cluster.createPullSecret(
                adminClient, NAMESPACE, PULL_SECRET_NAME, PRIVATE_IMAGE_REGISTRY, REGISTRY_USERNAME, REGISTRY_PASSWORD);
        cluster.createGamesNamespace(
                adminClient, NAMESPACE_FOR_ONE_GAME, Map.of("limits.memory", new Quantity("100Mi")));
        cluster.lockInstances(adminClient, NAMESPACE_FOR_ONE_GAME);
        cluster.createGamesNamespace(adminClient, NAMESPACE_WITHOUT_RULES, Map.of());
    }

    @AfterAll
    static void stopEnvironment() {
        adminClient.close();
        cluster.stop();
        IMAGE_REGISTRY.stop();
        PRIVATE_IMAGE_REGISTRY.stop();
        NETWORK.close();
    }

    private static KubernetesProperties createProperties(String namespace) {
        return new KubernetesProperties(
                namespace,
                GameCluster.GAME_ACCOUNT,
                PULL_SECRET_NAME,
                "traefik",
                // The same as in application.yaml.
                "docker.io/library/busybox@sha256:850f8d5ddea5167d5818f023fbbf809d9dcffc9d3c844e597e26b27b401ab7d5",
                Duration.ofSeconds(3),
                Duration.ofSeconds(3),
                Duration.ofSeconds(10),
                Duration.ofSeconds(2));
    }

    private static KubernetesOrchestrator createOrchestrator(Config connection, KubernetesProperties properties) {
        return new KubernetesOrchestrator(
                KubernetesConfiguration.createClient(connection, properties),
                new ReachabilityCheck(properties.reachabilityTimeout(), cluster.getTraefikAddress()),
                properties);
    }

    private static KubernetesOrchestrator createOrchestrator(String namespace) {
        return createOrchestrator(cluster.createHubConnection(adminClient, namespace), createProperties(namespace));
    }

    @Override
    protected KubernetesOrchestrator createOrchestrator() {
        return createOrchestrator(NAMESPACE);
    }

    @Override
    protected URI getTraefikAddress() {
        return cluster.getTraefikAddress();
    }

    @Override
    protected ImageRegistryContainer getImageRegistry() {
        return IMAGE_REGISTRY;
    }

    @Override
    protected ImageRegistryContainer getPrivateImageRegistry() {
        return PRIVATE_IMAGE_REGISTRY;
    }

    /** Only the first of the four parts exists. */
    @Override
    protected void startIncompletely(InstanceSpec spec) {
        var secret = new InstanceResources(createProperties(NAMESPACE)).createSecret(spec);
        adminClient.secrets().inNamespace(NAMESPACE).resource(secret).create();
    }

    private static List<String> findPartsOfInstance(String namespace, InstanceSpec spec) {
        var name = spec.sessionId().toInstanceName();
        return Stream.<HasMetadata>of(
                        adminClient
                                .secrets()
                                .inNamespace(namespace)
                                .withName(name)
                                .get(),
                        adminClient.pods().inNamespace(namespace).withName(name).get(),
                        adminClient
                                .services()
                                .inNamespace(namespace)
                                .withName(name)
                                .get(),
                        adminClient
                                .network()
                                .v1()
                                .ingresses()
                                .inNamespace(namespace)
                                .withName(name)
                                .get())
                .filter(part -> part != null)
                .map(HasMetadata::getKind)
                .toList();
    }

    private static InstanceSpec limitLifetime(InstanceSpec spec, Duration maxLifetime) {
        return new InstanceSpec(
                spec.sessionId(),
                spec.imageReference(),
                spec.imageDigest(),
                spec.hasPrivateImage(),
                spec.publicAddress(),
                spec.port(),
                spec.healthEndpoint(),
                spec.cpuMillis(),
                spec.memoryMib(),
                maxLifetime,
                spec.environment());
    }

    @Test
    void nothingIsLeftOfAStoppedInstance() {
        var orchestrator = createOrchestrator();
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of());
        awaitState(orchestrator, spec, InstanceState.READY);
        assertThat(findPartsOfInstance(NAMESPACE, spec)).containsExactly("Secret", "Pod", "Service", "Ingress");

        orchestrator.ensureStopped(spec.sessionId());

        await().atMost(PATIENCE).untilAsserted(() -> {
            // The hub considers it gone once it no longer finds it, so there must not be anything left by then.
            var states = findStates(orchestrator, spec);
            var parts = findPartsOfInstance(NAMESPACE, spec);
            if (states.isEmpty()) assertThat(parts).isEmpty();
            assertThat(states).isEmpty();
        });
    }

    @Test
    void aStartContinuesWhereverItWasInterrupted() {
        var orchestrator = createOrchestrator();
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of());
        awaitState(orchestrator, spec, InstanceState.READY);
        var name = spec.sessionId().toInstanceName();

        adminClient.services().inNamespace(NAMESPACE).withName(name).delete();
        assertThat(findStates(orchestrator, spec)).containsExactly(InstanceState.INCOMPLETE);
        awaitState(orchestrator, spec, InstanceState.READY);

        adminClient
                .network()
                .v1()
                .ingresses()
                .inNamespace(NAMESPACE)
                .withName(name)
                .delete();
        assertThat(findStates(orchestrator, spec)).containsExactly(InstanceState.INCOMPLETE);
        awaitState(orchestrator, spec, InstanceState.READY);
    }

    @Test
    void anExhaustedQuotaIsReported() {
        var orchestrator = createOrchestrator(NAMESPACE_FOR_ONE_GAME);
        var image = publishImage("1.0.0", Map.of());
        var first = createSpec(image, Map.of());
        var second = createSpec(image, Map.of());
        awaitState(orchestrator, first, InstanceState.READY);

        assertThatThrownBy(() -> orchestrator.ensureStarted(second))
                .isInstanceOfSatisfying(
                        InstanceStartException.class,
                        exception -> assertThat(exception.getReason())
                                .isEqualTo(InstanceStartException.Reason.CAPACITY_EXHAUSTED));
        assertThat(openPath(first, "/content")).as("the first one continues").isEqualTo("first\n");
        orchestrator.ensureStarted(first);

        orchestrator.ensureStopped(second.sessionId());
        orchestrator.ensureStopped(first.sessionId());
        await().atMost(PATIENCE)
                .untilAsserted(() -> assertThat(orchestrator.listInstances()).isEmpty());
        awaitState(orchestrator, createSpec(image, Map.of()), InstanceState.READY);
    }

    @Test
    void anInstanceEndsOnItsOwnIfTheHubNeverComesBack() {
        var orchestrator = createOrchestrator();
        var spec = limitLifetime(createSpec(publishImage("1.0.0", Map.of()), Map.of()), Duration.ofSeconds(8));
        awaitState(orchestrator, spec, InstanceState.READY);

        await().atMost(PATIENCE)
                .untilAsserted(() -> assertThat(findStates(orchestrator, spec)).containsExactly(InstanceState.ENDED));
    }

    /** See ADR 021. The game must not run without protection, not even for a moment. */
    @Test
    void aGameDoesNotStartWithoutNetworkRules() {
        var orchestrator = createOrchestrator(NAMESPACE_WITHOUT_RULES);
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of());

        awaitState(orchestrator, spec, InstanceState.ENDED);

        var gameContainer = adminClient
                .pods()
                .inNamespace(NAMESPACE_WITHOUT_RULES)
                .withName(spec.sessionId().toInstanceName())
                .get()
                .getStatus()
                .getContainerStatuses()
                .getFirst();
        assertThat(gameContainer.getState().getRunning()).isNull();
        assertThat(gameContainer.getState().getTerminated()).isNull();
    }

    @Test
    void aGameThatRunsAsRootIsRefused() {
        var orchestrator = createOrchestrator();
        var specs = Stream.of("0", "root", "nobody")
                .map(user -> createSpec(publishImage("root-" + user, Map.of("GAME_USER", user)), Map.of()))
                .toList();
        specs.forEach(orchestrator::ensureStarted);

        for (var spec : specs) awaitState(orchestrator, spec, InstanceState.IMAGE_UNAVAILABLE);
    }

    /** With an expired login, Kubernetes could not even load a public image. */
    @Test
    void aPublicImageDoesNotDependOnTheLogin() {
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of());
        createOrchestrator().ensureStarted(spec);

        var pod = adminClient
                .pods()
                .inNamespace(NAMESPACE)
                .withName(spec.sessionId().toInstanceName())
                .get();

        assertThat(pod.getSpec().getImagePullSecrets()).isEmpty();
    }

    /** Whoever may look at pods must not see the instance token. */
    @Test
    void thePodDoesNotContainTheInstanceToken() {
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of());
        createOrchestrator().ensureStarted(spec);

        var pod = adminClient
                .pods()
                .inNamespace(NAMESPACE)
                .withName(spec.sessionId().toInstanceName())
                .get();

        assertThat(pod.toString()).doesNotContain("token with");
    }

    /** A missing instance ends its session, so it makes a difference. */
    @Test
    void withoutKubernetesNothingIsKnown() {
        var connection = new ConfigBuilder(Config.empty())
                .withMasterUrl("https://localhost:1")
                .build();
        var orchestrator = createOrchestrator(connection, createProperties(NAMESPACE));

        assertThatThrownBy(orchestrator::listInstances).isInstanceOf(RuntimeException.class);
    }
}
