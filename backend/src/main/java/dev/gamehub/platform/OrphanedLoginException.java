package dev.gamehub.platform;

import org.springframework.http.HttpStatus;

/**
 * The user is logged in, but their account no longer exists. Ends all of their logins, see {@code ProblemHandler}. That
 * needs a database connection of its own, so it must not happen where this is thrown: a transaction holds one already.
 */
public class OrphanedLoginException extends ProblemException {

    private final String keycloakSubject;

    public OrphanedLoginException(String keycloakSubject) {
        super(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Not logged in");
        this.keycloakSubject = keycloakSubject;
    }

    public String getKeycloakSubject() {
        return keycloakSubject;
    }
}
