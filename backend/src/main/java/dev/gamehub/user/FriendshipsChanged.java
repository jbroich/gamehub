package dev.gamehub.user;

import java.util.UUID;

/** The friends or requests of this player are different now. Published before the transaction ends. */
public record FriendshipsChanged(UUID userId) {}
