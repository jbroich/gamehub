package dev.gamehub.platform;

import java.util.List;
import org.springframework.http.HttpStatus;

/** An error that the caller can understand. Reaches them as Problem Details according to RFC 9457. */
public class ProblemException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    private final String detail;
    private final transient List<InvalidField> invalidFields;

    /**
     * @param code stable, clients react to it
     * @param title for humans, without internal details
     */
    public ProblemException(HttpStatus status, String code, String title) {
        this(status, code, title, null, List.of());
    }

    /** @param detail what exactly is wrong this time, for humans as well */
    public ProblemException(HttpStatus status, String code, String title, String detail) {
        this(status, code, title, detail, List.of());
    }

    /** @param invalidFields everything that is wrong with the request, so that it can be corrected in one go */
    public ProblemException(HttpStatus status, String code, String title, List<InvalidField> invalidFields) {
        this(status, code, title, null, invalidFields);
    }

    private ProblemException(
            HttpStatus status, String code, String title, String detail, List<InvalidField> invalidFields) {
        super(title);
        this.status = status;
        this.code = code;
        this.detail = detail;
        this.invalidFields = List.copyOf(invalidFields);
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }

    /** Null if the title says it all. */
    public String getDetail() {
        return detail;
    }

    public List<InvalidField> getInvalidFields() {
        return invalidFields;
    }
}
