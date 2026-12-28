package dev.gamehub.lobby.call;

import java.util.UUID;

/** A call as the player sees it who got it. */
public record GameCallDetails(UUID lobbyId, UUID callerUserId, String callerName, String gameName) {}
