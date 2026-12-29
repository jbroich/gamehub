package dev.gamehub.session;

import java.util.UUID;

/** The players finished a round, and the session goes on. Published within the transaction that stores the round. */
public record RoundCompleted(UUID sessionId, UUID lobbyId) {}
