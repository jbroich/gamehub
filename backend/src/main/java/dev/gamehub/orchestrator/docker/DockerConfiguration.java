package dev.gamehub.orchestrator.docker;

import com.github.dockerjava.api.DockerClient;
import com.github.dockerjava.core.DefaultDockerClientConfig;
import com.github.dockerjava.core.DockerClientConfig;
import com.github.dockerjava.core.DockerClientImpl;
import com.github.dockerjava.zerodep.ZerodepDockerHttpClient;
import dev.gamehub.orchestrator.adapter.ReachabilityCheck;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Only for the machine of a developer, see ADR 010. Whoever controls Docker controls the whole machine, so a hub that
 * others can reach must never have this access.
 */
@Configuration
@ConditionalOnBooleanProperty("gamehub.docker.enabled")
@EnableConfigurationProperties(DockerProperties.class)
class DockerConfiguration {

    /** Finds Docker like its command line does, on Windows, macOS and Linux. Connects with the first call. */
    @Bean
    DockerOrchestrator dockerOrchestrator(DockerProperties properties) {
        return createOrchestrator(
                DefaultDockerClientConfig.createDefaultConfigBuilder().build(), properties);
    }

    static DockerOrchestrator createOrchestrator(DockerClientConfig configuration, DockerProperties properties) {
        return createOrchestrator(
                createClient(configuration, properties), createDownloadClient(configuration, properties), properties);
    }

    static DockerOrchestrator createOrchestrator(
            DockerClient dockerClient, DockerClient downloadClient, DockerProperties properties) {
        return new DockerOrchestrator(
                dockerClient,
                new ImageDownloads(downloadClient, properties.registryLogins()),
                new ReachabilityCheck(properties.reachabilityTimeout(), properties.traefikAddress()),
                properties);
    }

    /** Never waits forever. Otherwise, a Docker that hangs would also stop the hub from taking care of any session. */
    private static DockerClient createClient(DockerClientConfig configuration, DockerProperties properties) {
        var httpClient = createHttpClientBuilder(configuration, properties)
                .responseTimeout(properties.answerTimeout())
                .build();
        return DockerClientImpl.getInstance(configuration, httpClient);
    }

    /** Without a limit, because Docker may stay silent for long while it unpacks an image. Nobody waits for it. */
    static DockerClient createDownloadClient(DockerClientConfig configuration, DockerProperties properties) {
        return DockerClientImpl.getInstance(
                configuration,
                createHttpClientBuilder(configuration, properties).build());
    }

    private static ZerodepDockerHttpClient.Builder createHttpClientBuilder(
            DockerClientConfig configuration, DockerProperties properties) {
        return new ZerodepDockerHttpClient.Builder()
                .dockerHost(configuration.getDockerHost())
                .sslConfig(configuration.getSSLConfig())
                .connectionTimeout(properties.connectionTimeout());
    }
}
