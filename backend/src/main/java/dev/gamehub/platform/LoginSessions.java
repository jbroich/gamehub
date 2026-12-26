package dev.gamehub.platform;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.stereotype.Component;

/** The logins of a user on all devices. */
@Component
public class LoginSessions {

    private final FindByIndexNameSessionRepository<?> sessions;
    private final HttpServletRequest currentRequest;

    LoginSessions(FindByIndexNameSessionRepository<?> sessions, HttpServletRequest currentRequest) {
        this.sessions = sessions;
        this.currentRequest = currentRequest;
    }

    /**
     * Ends all logins of the user who sent the current request, including the one of this request.
     *
     * @param name the name of the principal, which is the ID in Keycloak
     */
    public void endAll(String name) {
        sessions.findByPrincipalName(name).keySet().forEach(sessions::deleteById);
        var current = currentRequest.getSession(false);
        if (current != null) current.invalidate();
    }
}
