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
 * @param reconnectPeriod how long a player still counts as connected after losing the connection
 * @param pingInterval how often the hub checks whether an open page is still there
 * @param gameCallLifetime how long a player can answer when somebody calls them into a lobby
 * @param outageConnectionLifetime how long a connection lasts while the login cannot be renewed
 */
@Validated
@ConfigurationProperties("gamehub.lobby")
public record LobbyProperties(
        @NotNull Duration inactivityLimit,
        @NotNull Duration inactivityCheckInterval,
        @Positive int maxWrongInviteCodes,
        @NotNull Duration wrongInviteCodePeriod,
        @NotNull Duration reconnectPeriod,
        @NotNull Duration pingInterval,
        @NotNull Duration gameCallLifetime,
        @NotNull Duration outageConnectionLifetime) {}
