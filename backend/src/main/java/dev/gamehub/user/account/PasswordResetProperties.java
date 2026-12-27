package dev.gamehub.user.account;

import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** @param lifetime how long somebody has time to choose a new password */
@Validated
@ConfigurationProperties("gamehub.password-reset")
record PasswordResetProperties(@NotNull Duration lifetime) {}
