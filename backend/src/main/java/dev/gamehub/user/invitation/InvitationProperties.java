package dev.gamehub.user.invitation;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param lifetime how long somebody has time to use an invitation
 * @param groupLifetime the same for an invitation that several people can use
 * @param groupSize how many accounts such an invitation is good for
 */
@Validated
@ConfigurationProperties("gamehub.invitation")
record InvitationProperties(
        @NotNull Duration lifetime,
        @NotNull Duration groupLifetime,
        @Positive int groupSize) {}
