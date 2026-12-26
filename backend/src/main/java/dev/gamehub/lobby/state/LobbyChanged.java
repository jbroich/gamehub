package dev.gamehub.lobby.state;

import java.util.UUID;

/** Published before the transaction ends. */
public record LobbyChanged(UUID lobbyId) {}
