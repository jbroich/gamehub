package dev.gamehub.registry.image;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

/** With the image registries from application.yaml. */
class RegistryPropertiesTest {

    @Configuration
    @EnableConfigurationProperties(RegistryProperties.class)
    static class OnlyTheProperties {}

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withUserConfiguration(OnlyTheProperties.class);

    private ApplicationContextRunner configureLogin(String registry) {
        return contextRunner.withPropertyValues(
                "gamehub.registry.logins[0].registry=" + registry,
                "gamehub.registry.logins[0].username=hub",
                "gamehub.registry.logins[0].password=password-of-the-hub");
    }

    @Test
    void theHubNeedsNoLogin() {
        contextRunner.run(context ->
                assertThat(context.getBean(RegistryProperties.class).logins()).isEmpty());
    }

    @Test
    void aLoginBelongsToOneRegistry() {
        configureLogin("ghcr.io").run(context -> {
            var properties = context.getBean(RegistryProperties.class);

            assertThat(properties.findLogin(
                            properties.findImageRegistry("ghcr.io").orElseThrow()))
                    .isPresent();
            assertThat(properties.findLogin(
                            properties.findImageRegistry("docker.io").orElseThrow()))
                    .isEmpty();
        });
    }

    @Test
    void aLoginForAnUnknownRegistryIsAMistake() {
        configureLogin("ghcr.example.test").run(context -> assertThat(context).hasFailed());
    }

    @Test
    void thePasswordDoesNotEndUpInALog() {
        configureLogin("ghcr.io")
                .run(context -> assertThat(
                                context.getBean(RegistryProperties.class).toString())
                        .contains("ghcr.io")
                        .doesNotContain("password-of-the-hub"));
    }
}
