package dev.gamehub.platform.security;

import dev.gamehub.platform.web.Problems;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Set;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Only accepts changes from the pages of the hub. Games run on sibling domains, for which SameSite cookies offer no
 * protection. See ARCHITECTURE.md 8.1.
 */
class OriginFilter extends OncePerRequestFilter {

    private static final Set<String> READ_ONLY_METHODS = Set.of("GET", "HEAD", "OPTIONS", "TRACE");

    private final String hubOrigin;
    private final Problems problems;

    OriginFilter(String hubOrigin, Problems problems) {
        this.hubOrigin = hubOrigin;
        this.problems = problems;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (READ_ONLY_METHODS.contains(request.getMethod())
                || hubOrigin.equals(request.getHeader(HttpHeaders.ORIGIN))) {
            chain.doFilter(request, response);
        } else {
            problems.sendProblem(
                    response, HttpStatus.FORBIDDEN, "ORIGIN_NOT_ALLOWED", "Request comes from another page");
        }
    }
}
