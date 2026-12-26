package dev.gamehub.lobby.state;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param inactivityLimit how long a lobby stays open without any change
 * @param inactivityCheckInterval how often the hub looks for such lobbies
 * @param maxWrongInviteCodes how many wrong invite codes a player may enter within the period
 */
@Validated
@ConfigurationProperties("gamehub.lobby")
public record LobbyProperties(
        @NotNull Duration inactivityLimit,
        @NotNull Duration inactivityCheckInterval,
        @Positive int maxWrongInviteCodes,
        @NotNull Duration wrongInviteCodePeriod) {}
