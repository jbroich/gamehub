package dev.gamehub.user;

import java.util.UUID;

/**
 * A player deleted their account. Published before the transaction ends, so that a listener removes its references
 * together with the profile or not at all.
 */
public record AccountDeleted(UUID userId) {}
