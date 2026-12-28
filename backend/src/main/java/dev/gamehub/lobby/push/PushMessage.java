package dev.gamehub.lobby.push;

import java.util.UUID;

/** What a browser gets to know. It puts the text together itself, in its own language. */
public record PushMessage(UUID lobbyId, String callerName, String gameName) {}
