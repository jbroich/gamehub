package dev.gamehub.orchestrator.docker;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.spy;

import com.github.dockerjava.api.DockerClient;
import com.github.dockerjava.api.async.ResultCallback;
import com.github.dockerjava.api.command.BuildImageResultCallback;
import com.github.dockerjava.api.exception.NotFoundException;
import com.github.dockerjava.core.DefaultDockerClientConfig;
import com.github.dockerjava.core.DockerClientImpl;
import com.github.dockerjava.zerodep.ZerodepDockerHttpClient;
import dev.gamehub.orchestrator.InstanceSpec;
import dev.gamehub.orchestrator.InstanceStartException;
import dev.gamehub.orchestrator.InstanceState;
import dev.gamehub.orchestrator.OrchestratorTest;
import dev.gamehub.orchestrator.SessionId;
import dev.gamehub.support.ImageRegistryContainer;
import java.io.File;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.ProxySelector;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.Network;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.lifecycle.Startables;
import org.testcontainers.utility.DockerImageName;

class DockerOrchestratorTest extends OrchestratorTest {

    private static final ImageRegistryContainer IMAGE_REGISTRY = new ImageRegistryContainer();
    private static final Network NETWORK = Network.newNetwork();

    /** The same version and settings as in compose.yaml. */
    private static final GenericContainer<?> TRAEFIK = new GenericContainer<>(DockerImageName.parse("traefik:v3.8.3"))
            .withNetwork(NETWORK)
            .withFileSystemBind("/var/run/docker.sock", "/var/run/docker.sock")
            .withCommand(
                    "--providers.docker=true",
                    "--providers.docker.exposedByDefault=false",
                    "--entryPoints.web.address=:80",
                    "--ping=true")
            .withExposedPorts(80, 8080)
            .waitingFor(Wait.forHttp("/ping").forPort(8080));

    private static DockerClient dockerClient;
    private static DockerProperties properties;

    @BeforeAll
    static void startEnvironment() {
        Startables.deepStart(IMAGE_REGISTRY, TRAEFIK).join();
        dockerClient = new DockerConfiguration().dockerClient();
        properties = createProperties("test-" + UUID.randomUUID());
    }

    @AfterAll
    static void stopEnvironment() {
        TRAEFIK.stop();
        IMAGE_REGISTRY.stop();
        NETWORK.close();
    }

    private static DockerProperties createProperties(String hubName) {
        return new DockerProperties(
                hubName,
                ((Network.NetworkImpl) NETWORK).getName(),
                URI.create("http://localhost:" + TRAEFIK.getMappedPort(80)),
                Duration.ofSeconds(2));
    }

    private static DockerOrchestrator createOrchestrator(DockerProperties properties) {
        return new DockerConfiguration().dockerOrchestrator(dockerClient, properties);
    }

    @Override
    protected DockerOrchestrator createOrchestrator() {
        return createOrchestrator(properties);
    }

    @Override
    protected URI createPublicAddress(SessionId sessionId) {
        return URI.create("http://" + sessionId.toInstanceName() + ".play.localhost:" + TRAEFIK.getMappedPort(80));
    }

    /** Docker accepts a registry without encryption on the own machine. */
    @Override
    protected PublishedImage publishImage(String tag, Map<String, String> buildArguments) {
        var reference = "localhost:" + IMAGE_REGISTRY.getMappedPort(5000) + "/dev/test-game:" + tag;
        var build = dockerClient
                .buildImageCmd(new File("src/test/resources/test-game"))
                .withTags(Set.of(reference));
        buildArguments.forEach(build::withBuildArg);
        build.exec(new BuildImageResultCallback()).awaitImageId();
        try {
            dockerClient
                    .pushImageCmd(reference)
                    .exec(new ResultCallback.Adapter<>())
                    .awaitCompletion();
        } catch (InterruptedException exception) {
            throw new AssertionError(exception);
        }
        var digest = dockerClient.inspectImageCmd(reference).exec().getRepoDigests().stream()
                .filter(repoDigest -> repoDigest.startsWith(reference.substring(0, reference.lastIndexOf(':'))))
                .map(repoDigest -> repoDigest.substring(repoDigest.indexOf('@') + 1))
                .findFirst()
                .orElseThrow();
        dockerClient.removeImageCmd(reference).withForce(true).exec();
        return new PublishedImage(reference, digest);
    }

    @Override
    protected String openPath(InstanceSpec spec, String path) {
        var traefik = properties.traefikAddress();
        var browser = HttpClient.newBuilder()
                .proxy(ProxySelector.of(new InetSocketAddress(traefik.getHost(), traefik.getPort())))
                .build();
        try {
            var request = HttpRequest.newBuilder(URI.create(spec.publicAddress() + path))
                    .timeout(Duration.ofSeconds(5))
                    .build();
            var answer = browser.send(request, BodyHandlers.ofString());
            return answer.statusCode() == 200 ? answer.body() : "";
        } catch (IOException exception) {
            return "";
        } catch (InterruptedException exception) {
            throw new AssertionError(exception);
        }
    }

    /** The container exists, but nobody has started it. */
    @Override
    protected void startIncompletely(InstanceSpec spec) {
        var crash = new IllegalStateException("the hub crashed");
        var interruptedClient = spy(dockerClient);
        doThrow(crash).when(interruptedClient).startContainerCmd(anyString());
        var interruptedOrchestrator = new DockerConfiguration().dockerOrchestrator(interruptedClient, properties);
        await().atMost(Duration.ofSeconds(60))
                .untilAsserted(() -> assertThatThrownBy(() -> interruptedOrchestrator.ensureStarted(spec))
                        .isSameAs(crash));
    }

    private static boolean isContainerPresent(String name) {
        try {
            dockerClient.inspectContainerCmd(name).exec();
            return true;
        } catch (NotFoundException exception) {
            return false;
        }
    }

    @Test
    void containersOfOthersAreNoneOfItsBusiness() {
        var spec = createSpec(publishImage("1.0.0", Map.of()), Map.of());
        awaitState(createOrchestrator(), spec, InstanceState.READY);
        var otherHub = createOrchestrator(createProperties("other-" + UUID.randomUUID()));

        assertThat(otherHub.listInstances()).isEmpty();
        assertThat(createOrchestrator().listInstances())
                .as("not even Traefik and the registry")
                .hasSize(1);
        assertThat(isContainerPresent(TRAEFIK.getContainerId())).isTrue();
    }

    @Test
    void aGameThatRunsAsRootIsRefusedLikeInTheCluster() {
        var orchestrator = createOrchestrator();
        for (var user : new String[] {"0", "root", "nobody"}) {
            var spec = createSpec(publishImage("root", Map.of("GAME_USER", user)), Map.of());
            await().atMost(Duration.ofSeconds(60))
                    .untilAsserted(() -> assertThatThrownBy(() -> orchestrator.ensureStarted(spec))
                            .isInstanceOfSatisfying(
                                    InstanceStartException.class,
                                    exception -> assertThat(exception.getReason())
                                            .isEqualTo(InstanceStartException.Reason.IMAGE_UNAVAILABLE)));
            assertThat(isContainerPresent(spec.sessionId().toInstanceName())).isFalse();
        }
    }

    /** The hub also runs while Docker is not started. */
    @Test
    void withoutDockerNothingIsKnown() {
        var configuration = DefaultDockerClientConfig.createDefaultConfigBuilder()
                .withDockerHost("tcp://localhost:1")
                .build();
        var httpClient = new ZerodepDockerHttpClient.Builder()
                .dockerHost(configuration.getDockerHost())
                .build();
        var orchestrator = new DockerConfiguration()
                .dockerOrchestrator(DockerClientImpl.getInstance(configuration, httpClient), properties);

        assertThatThrownBy(orchestrator::listInstances).isInstanceOf(RuntimeException.class);
    }
}
