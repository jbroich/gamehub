package dev.gamehub.statistics.result;

import jakarta.validation.constraints.NotNull;
import java.time.ZoneId;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** @param timeZone decides when a day or a month begins for the players */
@Validated
@ConfigurationProperties("gamehub.statistics")
record StatisticsProperties(@NotNull ZoneId timeZone) {}
