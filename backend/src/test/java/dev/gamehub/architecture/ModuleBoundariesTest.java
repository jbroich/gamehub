package dev.gamehub.architecture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tngtech.archunit.core.importer.ImportOption;
import dev.gamehub.GameHubApplication;
import dev.gamehub.architecture.fixture.ViolatingApplication;
import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;
import org.springframework.modulith.core.Violations;

class ModuleBoundariesTest {

    @Test
    void modulesRespectTheirBoundaries() {
        var modules = ApplicationModules.of(GameHubApplication.class);

        assertThat(modules.stream().map(module -> module.getIdentifier().toString()))
                .containsExactlyInAnyOrder(
                        "user", "registry", "lobby", "session", "orchestrator", "statistics", "platform");
        modules.verify();
    }

    /** Proves that the check works and is not just green for lack of code. */
    @Test
    void accessToInternalsOfAnotherModuleIsRejected() {
        // Modulith skips test classes, but that is exactly where the violating example lives.
        ImportOption includeTests = location -> true;
        var modules = ApplicationModules.of(ViolatingApplication.class, includeTests);

        assertThatThrownBy(modules::verify)
                .isInstanceOf(Violations.class)
                .hasMessageContaining("beta")
                .hasMessageContaining("AlphaInternal");
    }
}
