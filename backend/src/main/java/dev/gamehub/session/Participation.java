package dev.gamehub.session;

/** What a member of a lobby has to do with its active session. */
public enum Participation {
    /** Joined the lobby after the start and waits for the next session, or there is no active one. */
    NONE,
    /** Takes part, but has not opened the game yet. */
    NOT_ENTERED,
    /** Has opened the game at least once, and may have left it again. */
    ENTERED
}
