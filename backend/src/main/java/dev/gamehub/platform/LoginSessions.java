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
     * @param keycloakSubject the ID of the user in Keycloak, which Spring Security uses as the name of the principal
     */
    public void endAllSessions(String keycloakSubject) {
        sessions.findByPrincipalName(keycloakSubject).keySet().forEach(sessions::deleteById);
        var currentSession = currentRequest.getSession(false);
        if (currentSession != null) currentSession.invalidate();
    }
}
