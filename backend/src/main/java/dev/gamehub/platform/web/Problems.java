package dev.gamehub.platform.web;

import dev.gamehub.platform.HubProperties;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** Creates all errors of the hub, so that they look the same everywhere. */
@Component
public class Problems {

    private final HubProperties properties;
    private final JsonMapper jsonMapper;

    Problems(HubProperties properties, JsonMapper jsonMapper) {
        this.properties = properties;
        this.jsonMapper = jsonMapper;
    }

    public ProblemDetail createProblem(HttpStatus status, String code, String title) {
        var problem = ProblemDetail.forStatus(status);
        var pathName = code.toLowerCase(Locale.ROOT).replace('_', '-');
        problem.setType(properties.publicUrl().resolve("/problems/" + pathName));
        problem.setTitle(title);
        problem.setProperty("code", code);
        return problem;
    }

    /** For filters, which run outside of Spring MVC. */
    public void sendProblem(HttpServletResponse response, HttpStatus status, String code, String title)
            throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write(jsonMapper.writeValueAsString(createProblem(status, code, title)));
    }
}
