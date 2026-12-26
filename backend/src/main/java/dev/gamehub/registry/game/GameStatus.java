package dev.gamehub.registry.game;

enum GameStatus {
    ACTIVE,
    /** An admin disabled it. Nobody can start new sessions. */
    DISABLED
}
