package dev.gamehub.registry.game;

public enum GameStatus {
    ACTIVE,
    /** An admin disabled it. Nobody can start new sessions. */
    DISABLED
}
