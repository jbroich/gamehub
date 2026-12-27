package dev.gamehub.statistics.leaderboard;

import jakarta.validation.constraints.NotNull;
import java.time.ZoneId;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** @param timeZone decides when a month begins for the players */
@Validated
@ConfigurationProperties("gamehub.leaderboard")
record LeaderboardProperties(@NotNull ZoneId timeZone) {}
