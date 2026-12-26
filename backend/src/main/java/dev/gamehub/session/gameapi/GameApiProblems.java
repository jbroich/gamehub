package dev.gamehub.session.gameapi;

import dev.gamehub.platform.ProblemException;
import org.springframework.http.HttpStatus;

/** The errors that the contract defines. Games react to the codes, so they never change within v1. */
final class GameApiProblems {

    private GameApiProblems() {}

    static ProblemException createSessionEnded() {
        return new ProblemException(HttpStatus.CONFLICT, "SESSION_ENDED", "Session has already ended");
    }

    /** The same for every reason, so that nobody learns anything about codes that are not meant for them. */
    static ProblemException createTicketInvalid() {
        return new ProblemException(HttpStatus.UNPROCESSABLE_CONTENT, "TICKET_INVALID", "One-time code is not valid");
    }

    static ProblemException createResultConflict() {
        return new ProblemException(HttpStatus.CONFLICT, "RESULT_CONFLICT", "A different result is already stored");
    }

    static ProblemException createResultInvalid(String detail) {
        return new ProblemException(
                HttpStatus.UNPROCESSABLE_CONTENT, "RESULT_INVALID", "Result does not match the participants", detail);
    }

    /** Games repeat a request after a status of 500 or higher, and a moment later the session is running. */
    static ProblemException createSessionNotRunning() {
        return new ProblemException(
                HttpStatus.SERVICE_UNAVAILABLE, "SESSION_NOT_RUNNING", "Session is not running yet, try again");
    }
}
