package dev.gamehub.session;

import java.util.UUID;

/**
 * A session reached a final state, whatever the reason. Published within the transaction that ends it, so that the
 * lobby opens together with the end of the session or not at all.
 */
public record SessionEnded(UUID sessionId, UUID lobbyId) {}
