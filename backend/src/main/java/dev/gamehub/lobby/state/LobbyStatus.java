package dev.gamehub.lobby.state;

public enum LobbyStatus {
    /** The members get ready for the next session. */
    OPEN,
    /** A session is running. */
    IN_GAME,
    /** Nobody is left. A closed lobby never opens again. */
    CLOSED
}
