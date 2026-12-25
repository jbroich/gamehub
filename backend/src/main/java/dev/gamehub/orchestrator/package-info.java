/** Starten, Stoppen und Auflisten von Spielinstanzen. Kennt weder Spieler noch Lobbys. */
@ApplicationModule(
        displayName = "Orchestrator",
        allowedDependencies = {"platform"})
package dev.gamehub.orchestrator;

import org.springframework.modulith.ApplicationModule;
