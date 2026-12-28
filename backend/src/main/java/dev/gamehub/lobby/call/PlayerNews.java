package dev.gamehub.lobby.call;

import java.util.List;

/** What every page of the hub shows to a player: always everything, so nothing is lost with a connection. */
public record PlayerNews(List<GameCallDetails> calls) {}
