package dev.gamehub.lobby.call;

import java.util.UUID;

/** The calls that this player sees may be different now. */
public record GameCallsChanged(UUID userId) {}
