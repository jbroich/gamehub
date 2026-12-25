/** Starts, stops and lists game instances. Knows neither players nor lobbies. */
@ApplicationModule(
        displayName = "Orchestrator",
        allowedDependencies = {"platform"})
package dev.gamehub.orchestrator;

import org.springframework.modulith.ApplicationModule;
