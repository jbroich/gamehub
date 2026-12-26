package dev.gamehub.lobby.state;

import dev.gamehub.platform.ProblemException;
import org.springframework.http.HttpStatus;

/** Errors that several classes report. */
public final class LobbyProblems {

    private LobbyProblems() {}

    /** Also for a lobby that exists, so that nobody learns about the lobbies of others. */
    public static ProblemException createLobbyNotFound() {
        return new ProblemException(HttpStatus.NOT_FOUND, "LOBBY_NOT_FOUND", "You are not in this lobby");
    }

    public static ProblemException createNotTheHost() {
        return new ProblemException(HttpStatus.FORBIDDEN, "NOT_THE_HOST", "Only the host can do this");
    }

    public static ProblemException createLobbyNotReady(String detail) {
        return new ProblemException(HttpStatus.CONFLICT, "LOBBY_NOT_READY", "Lobby is not ready to start", detail);
    }

    static ProblemException createMemberNotFound() {
        return new ProblemException(HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND", "This player is not in the lobby");
    }
}
