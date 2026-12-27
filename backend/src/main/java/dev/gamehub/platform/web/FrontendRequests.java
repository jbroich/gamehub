package dev.gamehub.platform.web;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpMethod;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.AndRequestMatcher;
import org.springframework.security.web.util.matcher.NegatedRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

/** Tells requests for the pages, scripts and images of the frontend from everything else. */
public final class FrontendRequests {

    /**
     * Compares paths in the same way as Spring MVC finds controllers. Otherwise, another way to write a path, such as
     * "/%61pi", could count as a page here and still reach a controller.
     */
    private static final RequestMatcher BACKEND = new OrRequestMatcher(
            createPathMatcher("/api/**"),
            createPathMatcher("/ws/**"),
            createPathMatcher("/oauth2/**"),
            createPathMatcher("/login/**"),
            createPathMatcher("/actuator/**"),
            createPathMatcher("/game-api/**"),
            createPathMatcher("/error/**"));

    private static final RequestMatcher FRONTEND =
            new AndRequestMatcher(createGetMatcher(), new NegatedRequestMatcher(BACKEND));

    private FrontendRequests() {}

    private static RequestMatcher createPathMatcher(String pattern) {
        return PathPatternRequestMatcher.withDefaults().matcher(pattern);
    }

    private static RequestMatcher createGetMatcher() {
        return PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, "/**");
    }

    public static boolean isFrontendRequest(HttpServletRequest request) {
        return FRONTEND.matches(request);
    }

    /** Which page it is, only the frontend knows. All files have an extension, no page has one. */
    static boolean isPageRequest(HttpServletRequest request) {
        var path = request.getServletPath();
        return isFrontendRequest(request)
                && !path.substring(path.lastIndexOf('/')).contains(".");
    }
}
