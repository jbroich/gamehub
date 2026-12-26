package dev.gamehub.session.gameapi;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.preauth.PreAuthenticatedAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

/** Recognizes an instance by its token. Its session ID is then the principal of the request. */
class InstanceTokenFilter extends OncePerRequestFilter {

    /** The name of the scheme may be written in upper or lower case, according to RFC 9110. */
    private static final Pattern BEARER_TOKEN = Pattern.compile("(?i:Bearer) +(\\S+)");

    private final InstanceTokens instanceTokens;

    InstanceTokenFilter(InstanceTokens instanceTokens) {
        this.instanceTokens = instanceTokens;
    }

    /** Requests without a valid token go on as well. Spring Security refuses them afterwards. */
    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        findToken(request).flatMap(instanceTokens::findSessionId).ifPresent(InstanceTokenFilter::authenticate);
        chain.doFilter(request, response);
    }

    private static Optional<String> findToken(HttpServletRequest request) {
        return Optional.ofNullable(request.getHeader(HttpHeaders.AUTHORIZATION))
                .map(BEARER_TOKEN::matcher)
                .filter(matcher -> matcher.matches())
                .map(matcher -> matcher.group(1));
    }

    private static void authenticate(UUID sessionId) {
        var securityContext = SecurityContextHolder.createEmptyContext();
        securityContext.setAuthentication(new PreAuthenticatedAuthenticationToken(sessionId, null, List.of()));
        SecurityContextHolder.setContext(securityContext);
    }
}
