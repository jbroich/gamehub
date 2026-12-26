package dev.gamehub.platform.web;

import dev.gamehub.platform.ProblemException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
class ProblemHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ProblemHandler.class);

    private final Problems problems;

    ProblemHandler(Problems problems) {
        this.problems = problems;
    }

    @ExceptionHandler
    ProblemDetail handle(ProblemException e) {
        return problems.of(e.status(), e.code(), e.getMessage());
    }

    /** Spring Security answers these itself. */
    @ExceptionHandler
    void handle(AccessDeniedException e) {
        throw e;
    }

    @ExceptionHandler
    ProblemDetail handle(Exception e) {
        log.error("Unexpected error", e);
        return problems.of(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "Something went wrong");
    }

    /** Everything Spring MVC refuses on its own, without its texts, which may name internals. */
    @Override
    protected ResponseEntity<Object> handleExceptionInternal(
            Exception e, Object body, HttpHeaders headers, HttpStatusCode statusCode, WebRequest request) {
        var status = HttpStatus.valueOf(statusCode.value());
        var problem = switch (status) {
            case BAD_REQUEST -> problems.of(status, "REQUEST_INVALID", "Request is not valid");
            case NOT_FOUND -> problems.of(status, "NOT_FOUND", "This does not exist");
            default -> problems.of(status, status.name(), status.getReasonPhrase());
        };
        return ResponseEntity.status(status).headers(headers).body(problem);
    }
}
