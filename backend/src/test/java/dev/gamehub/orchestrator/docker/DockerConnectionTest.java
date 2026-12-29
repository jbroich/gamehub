package dev.gamehub.orchestrator.docker;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.github.dockerjava.core.DefaultDockerClientConfig;
import com.sun.net.httpserver.HttpServer;
import dev.gamehub.orchestrator.SessionId;
import dev.gamehub.orchestrator.docker.DockerProperties.RegistryLogin;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.Timeout.ThreadMode;
import org.junit.jupiter.api.io.TempDir;

/** How the hub talks to Docker, with a stand-in that shows what arrives. */
class DockerConnectionTest {

    @TempDir
    private Path dockerDirectory;

    private DefaultDockerClientConfig createConfiguration(int port) {
        return DefaultDockerClientConfig.createDefaultConfigBuilder()
                .withDockerHost("tcp://localhost:" + port)
                .withDockerConfig(dockerDirectory.toString())
                .build();
    }

    private static DockerProperties createProperties() {
        return new DockerProperties(
                "test",
                "games",
                URI.create("http://localhost:1"),
                List.of(new RegistryLogin("ghcr.io", "hub", "token-of-the-hub")),
                Duration.ofSeconds(1),
                Duration.ofSeconds(1),
                Duration.ofSeconds(1));
    }

    /** Otherwise the reconciler would never run again. */
    @Test
    // In a thread of its own, because a thread that waits for a network cannot be interrupted.
    @Timeout(value = 20, threadMode = ThreadMode.SEPARATE_THREAD)
    void aDockerThatNeverAnswersIsNotWaitedForForever() throws IOException {
        // Accepts connections, but nobody reads from them.
        try (var silentServer = new ServerSocket(0, 10, InetAddress.getLoopbackAddress())) {
            var orchestrator = DockerConfiguration.createOrchestrator(
                    createConfiguration(silentServer.getLocalPort()), createProperties());

            assertThatThrownBy(orchestrator::listInstances).isInstanceOf(RuntimeException.class);
        }
    }

    /** An old login of the developer must not get in the way. */
    @Test
    void publicImagesAreLoadedWithoutAnyLogin() throws Exception {
        assertThat(findLoginForDownload("ghcr.io/developer/game", false))
                .doesNotContain("developer\"", "old-token", "token-of-the-hub");
    }

    @Test
    void privateImagesAreLoadedWithTheLoginOfTheHub() throws Exception {
        assertThat(findLoginForDownload("ghcr.io/developer/game", true))
                .contains("\"hub\"", "token-of-the-hub")
                .doesNotContain("developer\"", "old-token");
    }

    @Test
    void aLoginIsOnlySentToItsRegistry() throws Exception {
        assertThat(findLoginForDownload("quay.io/developer/game", true)).doesNotContain("token-of-the-hub");
    }

    /** What Docker receives, on a machine where the developer has a login of their own. */
    private String findLoginForDownload(String repository, boolean isPrivate) throws Exception {
        var login = Base64.getEncoder().encodeToString("developer:old-token".getBytes(StandardCharsets.UTF_8));
        Files.writeString(dockerDirectory.resolve("config.json"), """
                {"auths": {"ghcr.io": {"auth": "%s"}}}""".formatted(login));
        var receivedLogins = new ArrayBlockingQueue<String>(1);
        var server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", exchange -> {
            receivedLogins.offer(String.valueOf(exchange.getRequestHeaders().getFirst("X-Registry-Auth")));
            exchange.sendResponseHeaders(200, -1);
            exchange.close();
        });
        server.start();
        try {
            var client = DockerConfiguration.createDownloadClient(
                    createConfiguration(server.getAddress().getPort()), createProperties());
            new ImageDownloads(client, createProperties().registryLogins())
                    .startDownload(
                            new SessionId(UUID.randomUUID()), repository + "@sha256:" + "0".repeat(64), isPrivate);

            var receivedLogin = receivedLogins.poll(10, TimeUnit.SECONDS);

            assertThat(receivedLogin).isNotNull();
            return decode(receivedLogin);
        } finally {
            server.stop(0);
        }
    }

    private static String decode(String header) {
        return header.equals("null") ? "" : new String(Base64.getUrlDecoder().decode(header), StandardCharsets.UTF_8);
    }
}
