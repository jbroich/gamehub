package dev.gamehub.session.gameapi;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.unit.DataSize;
import org.springframework.validation.annotation.Validated;

/**
 * @param port only for games, never reachable from the internet. 0 takes any free one.
 * @param maxRequestSize how much a game may send at once
 */
@Validated
@ConfigurationProperties("gamehub.game-api")
record GameApiProperties(
        @Min(0) @Max(65535) int port, @NotNull DataSize maxRequestSize) {}
