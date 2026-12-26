package dev.gamehub.session.lifecycle;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

@ExtendWith(OutputCaptureExtension.class)
class SessionPropertiesTest {

    private static final String KEY = "0123456789abcdef0123456789abcdef";

    private final ApplicationContextRunner hub = new ApplicationContextRunner()
            .withUserConfiguration(LifecycleConfiguration.class)
            .withPropertyValues(
                    "gamehub.session.start-limit=180s",
                    "gamehub.session.one-time-code-lifetime=60s",
                    "gamehub.session.instance-token-grace-period=5m",
                    "gamehub.session.instance-address=https://gs-{id}.play.example.com");

    @Test
    void theAddressContainsTheSessionIdWithoutHyphens() {
        hub.withPropertyValues("gamehub.session.instance-token-key=" + KEY).run(context -> {
            var properties = context.getBean(SessionProperties.class);

            assertThat(properties.createInstanceAddress(UUID.fromString("6f1c0b0e-3b0a-4a53-9f3f-0d6a4f2f7a11")))
                    .isEqualTo("https://gs-6f1c0b0e3b0a4a539f3f0d6a4f2f7a11.play.example.com");
            assertThat(properties.toString()).doesNotContain(KEY);
        });
    }

    @Test
    void theHubDoesNotStartWithoutAKey() {
        hub.run(context -> assertThat(context)
                .getFailure()
                .rootCause()
                .hasMessage("gamehub.session.instance-token-key must have at least 32 bytes"));
    }

    @Test
    void aShortKeyIsRefusedWithoutPrintingIt(CapturedOutput output) {
        var shortKey = KEY.substring(1);

        hub.withPropertyValues("gamehub.session.instance-token-key=" + shortKey).run(context -> {
            assertThat(context).hasFailed();
            for (var failure = context.getStartupFailure(); failure != null; failure = failure.getCause()) {
                assertThat(failure.toString()).doesNotContain(shortKey);
            }
        });
        assertThat(output).doesNotContain(shortKey);
    }

    @ParameterizedTest
    @ValueSource(strings = {"https://play.example.com", "https://gs-{id}.play.example.com/"})
    void anAddressThatCannotWorkIsRefused(String address) {
        hub.withPropertyValues(
                        "gamehub.session.instance-token-key=" + KEY, "gamehub.session.instance-address=" + address)
                .run(context -> assertThat(context).hasFailed());
    }
}
