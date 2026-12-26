package dev.gamehub.registry;

import java.util.UUID;

/** Something about a game may look different now. Published before the transaction ends. */
public record GameChanged(UUID gameId) {}
