package dev.gamehub.lobby.arcade;

import jakarta.validation.constraints.Positive;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param walkingSpeed in meters per second. The pages learn it from the hub, so that everybody sees the same.
 * @param maxDistance how far from the entrance somebody can be, in meters and in each direction
 */
@Validated
@ConfigurationProperties("gamehub.arcade")
record ArcadeProperties(
        @Positive double walkingSpeed, @Positive double maxDistance) {}
