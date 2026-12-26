package dev.gamehub.session;

import java.util.UUID;

/** The instance is ready, so the players can enter. Published within the transaction that changes the session. */
public record SessionReady(UUID sessionId, UUID lobbyId) {}
