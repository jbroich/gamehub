package dev.gamehub.user;

import java.util.UUID;

/** A player has another display name. Published before the transaction ends. */
public record DisplayNameChanged(UUID userId) {}
