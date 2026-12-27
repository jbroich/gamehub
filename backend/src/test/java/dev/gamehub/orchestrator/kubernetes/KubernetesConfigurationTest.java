package dev.gamehub.orchestrator.kubernetes;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.orchestrator.GameInstanceOrchestrator;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/** With the values from application.yaml. The connection is only made with the first call. */
class KubernetesConfigurationTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withUserConfiguration(KubernetesConfiguration.class);

    @Test
    void theHubOnlyUsesKubernetesIfItIsSwitchedOn() {
        contextRunner.run(context -> assertThat(context).doesNotHaveBean(GameInstanceOrchestrator.class));
    }

    @Test
    void theSwitchIsAllItTakes() {
        contextRunner
                .withPropertyValues("gamehub.kubernetes.enabled=true")
                .run(context -> assertThat(context).hasSingleBean(KubernetesOrchestrator.class));
    }

    /** A tag could stand for something else tomorrow. */
    @Test
    void theImageForTheNetworkRulesNeedsADigest() {
        contextRunner
                .withPropertyValues(
                        "gamehub.kubernetes.enabled=true", "gamehub.kubernetes.network-rules-image=busybox:1.38.0")
                .run(context -> assertThat(context).hasFailed());
    }
}
