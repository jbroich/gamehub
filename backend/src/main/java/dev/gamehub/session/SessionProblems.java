package dev.gamehub.session;

import dev.gamehub.platform.ProblemException;
import org.springframework.http.HttpStatus;

/** Errors that other modules report as well. */
public final class SessionProblems {

    private SessionProblems() {}

    /** Also for a session that exists, so that nobody learns about the sessions of others. */
    public static ProblemException createSessionNotFound() {
        return new ProblemException(HttpStatus.NOT_FOUND, "SESSION_NOT_FOUND", "You do not take part in this session");
    }

    public static ProblemException createSessionNotRunning() {
        return new ProblemException(HttpStatus.CONFLICT, "SESSION_NOT_RUNNING", "This game is not running");
    }

    static ProblemException createLateJoinNotSupported() {
        return new ProblemException(
                HttpStatus.CONFLICT, "LATE_JOIN_NOT_SUPPORTED", "This game does not let players join later");
    }

    static ProblemException createSessionFull() {
        return new ProblemException(HttpStatus.CONFLICT, "SESSION_FULL", "This game has no free place");
    }
}
