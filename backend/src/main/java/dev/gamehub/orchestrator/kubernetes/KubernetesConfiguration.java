package dev.gamehub.orchestrator.kubernetes;

import dev.gamehub.orchestrator.adapter.ReachabilityCheck;
import io.fabric8.kubernetes.client.Config;
import io.fabric8.kubernetes.client.ConfigBuilder;
import io.fabric8.kubernetes.client.KubernetesClient;
import io.fabric8.kubernetes.client.KubernetesClientBuilder;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** For the hub in the cluster. */
@Configuration
@ConditionalOnBooleanProperty("gamehub.kubernetes.enabled")
@EnableConfigurationProperties(KubernetesProperties.class)
class KubernetesConfiguration {

    /** Finds the cluster and the service account of the hub on its own. Connects with the first call. */
    @Bean
    KubernetesClient kubernetesClient(KubernetesProperties properties) {
        return createClient(Config.autoConfigure(null), properties);
    }

    @Bean
    KubernetesOrchestrator kubernetesOrchestrator(KubernetesClient kubernetesClient, KubernetesProperties properties) {
        return new KubernetesOrchestrator(
                kubernetesClient, new ReachabilityCheck(properties.reachabilityTimeout()), properties);
    }

    /**
     * Never waits for long and never tries again on its own. The reconciler does that in its next run, and until then
     * it can take care of the other sessions.
     */
    static KubernetesClient createClient(Config connection, KubernetesProperties properties) {
        var config = new ConfigBuilder(connection)
                .withConnectionTimeout(
                        Math.toIntExact(properties.connectionTimeout().toMillis()))
                .withRequestTimeout(Math.toIntExact(properties.answerTimeout().toMillis()))
                .withRequestRetryBackoffLimit(0)
                .build();
        return new KubernetesClientBuilder().withConfig(config).build();
    }
}
