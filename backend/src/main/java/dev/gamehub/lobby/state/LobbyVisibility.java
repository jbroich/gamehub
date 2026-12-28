package dev.gamehub.lobby.state;

/** Who can find a lobby. The invite code always works. */
public enum LobbyVisibility {
    /** Only whoever has the invite code. */
    PRIVATE,
    /** Everybody with an account. */
    PUBLIC
}
