package dev.gamehub.platform.web;

import dev.gamehub.platform.LoginSessions;
import dev.gamehub.platform.OrphanedLoginException;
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
    private final LoginSessions loginSessions;

    ProblemHandler(Problems problems, LoginSessions loginSessions) {
        this.problems = problems;
        this.loginSessions = loginSessions;
    }

    /** Runs after the transaction, so its database connection is free again. */
    @ExceptionHandler
    ProblemDetail handleOrphanedLogin(OrphanedLoginException exception) {
        loginSessions.endAllSessions(exception.getKeycloakSubject());
        return handleProblem(exception);
    }

    @ExceptionHandler
    ProblemDetail handleProblem(ProblemException exception) {
        var problem = problems.createProblem(exception.getStatus(), exception.getCode(), exception.getMessage());
        problem.setDetail(exception.getDetail());
        if (!exception.getInvalidFields().isEmpty()) problem.setProperty("errors", exception.getInvalidFields());
        return problem;
    }

    /** Spring Security answers these itself. */
    @ExceptionHandler
    void rethrowAccessDenied(AccessDeniedException exception) {
        throw exception;
    }

    @ExceptionHandler
    ProblemDetail handleUnexpectedError(Exception exception) {
        log.error("Unexpected error", exception);
        return problems.createProblem(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "Something went wrong");
    }

    /** Everything Spring MVC refuses on its own, without its texts, which may name internals. */
    @Override
    protected ResponseEntity<Object> handleExceptionInternal(
            Exception exception, Object body, HttpHeaders headers, HttpStatusCode statusCode, WebRequest request) {
        var status = HttpStatus.valueOf(statusCode.value());
        var problem = switch (status) {
            case BAD_REQUEST -> problems.createProblem(status, "REQUEST_INVALID", "Request is not valid");
            case NOT_FOUND -> problems.createProblem(status, "NOT_FOUND", "This does not exist");
            default -> problems.createProblem(status, status.name(), status.getReasonPhrase());
        };
        return ResponseEntity.status(status).headers(headers).body(problem);
    }
}
