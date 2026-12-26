package dev.gamehub.lobby.live;

import org.springframework.web.socket.CloseStatus;

/** Why the hub closes a connection. The page reacts to the code, 4000 to 4999 are free for applications. */
final class ConnectionEnd {

    /** Connecting again checks whether the player is still logged in, see ADR 020. */
    static final CloseStatus LOGIN_CHECK_DUE = new CloseStatus(4000, "LOGIN_CHECK_DUE");

    static final CloseStatus REMOVED_BY_HOST = new CloseStatus(4001, "REMOVED_BY_HOST");
    static final CloseStatus LOBBY_CLOSED = new CloseStatus(4002, "LOBBY_CLOSED");
    static final CloseStatus LEFT_LOBBY = new CloseStatus(4003, "LEFT_LOBBY");

    /** The page has not answered for a while. If it is still there, it connects again. */
    static final CloseStatus UNREACHABLE = CloseStatus.SESSION_NOT_RELIABLE;

    /** The hub could not read the lobby. The page connects again and then gets the newest state. */
    static final CloseStatus STATE_UNKNOWN = CloseStatus.SERVER_ERROR;

    private ConnectionEnd() {}
}
