/** Leaderboards, later achievements. Calculates from what other modules remember and stores as little as possible. */
@ApplicationModule(
        displayName = "Statistics",
        allowedDependencies = {"platform", "registry", "session", "user"})
package dev.gamehub.statistics;

import org.springframework.modulith.ApplicationModule;
