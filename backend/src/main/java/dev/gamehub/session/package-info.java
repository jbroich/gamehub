/** Lebenszyklus einer Partie, Einmalcodes und Game API. */
@ApplicationModule(
        displayName = "Session",
        allowedDependencies = {"platform", "registry", "user", "orchestrator"})
package dev.gamehub.session;

import org.springframework.modulith.ApplicationModule;
