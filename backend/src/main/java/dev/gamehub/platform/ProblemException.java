package dev.gamehub.platform;

import java.util.List;
import org.springframework.http.HttpStatus;

/** An error that the caller can understand. Reaches them as Problem Details according to RFC 9457. */
public class ProblemException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    private final transient List<InvalidField> invalidFields;

    /**
     * @param code stable, clients react to it
     * @param title for humans, without internal details
     */
    public ProblemException(HttpStatus status, String code, String title) {
        this(status, code, title, List.of());
    }

    /** @param invalidFields everything that is wrong with the request, so that it can be corrected in one go */
    public ProblemException(HttpStatus status, String code, String title, List<InvalidField> invalidFields) {
        super(title);
        this.status = status;
        this.code = code;
        this.invalidFields = List.copyOf(invalidFields);
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }

    public List<InvalidField> getInvalidFields() {
        return invalidFields;
    }
}
