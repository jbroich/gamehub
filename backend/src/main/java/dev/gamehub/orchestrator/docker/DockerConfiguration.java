package dev.gamehub.orchestrator.docker;

import com.github.dockerjava.api.DockerClient;
import com.github.dockerjava.core.DefaultDockerClientConfig;
import com.github.dockerjava.core.DockerClientImpl;
import com.github.dockerjava.zerodep.ZerodepDockerHttpClient;
import java.time.Duration;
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
    DockerClient dockerClient() {
        var configuration =
                DefaultDockerClientConfig.createDefaultConfigBuilder().build();
        var httpClient = new ZerodepDockerHttpClient.Builder()
                .dockerHost(configuration.getDockerHost())
                .sslConfig(configuration.getSSLConfig())
                .connectionTimeout(Duration.ofSeconds(3))
                .build();
        return DockerClientImpl.getInstance(configuration, httpClient);
    }

    @Bean
    DockerOrchestrator dockerOrchestrator(DockerClient dockerClient, DockerProperties properties) {
        return new DockerOrchestrator(
                dockerClient, new ImageDownloads(dockerClient), new ReachabilityCheck(properties), properties);
    }
}
