package dev.gamehub.platform;

import org.springframework.http.HttpStatus;

/** An error that the caller can understand. Reaches them as Problem Details according to RFC 9457. */
public class ProblemException extends RuntimeException {

    private final HttpStatus status;
    private final String code;

    /**
     * @param code stable, clients react to it
     * @param title for humans, without internal details
     */
    public ProblemException(HttpStatus status, String code, String title) {
        super(title);
        this.status = status;
        this.code = code;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }
}
