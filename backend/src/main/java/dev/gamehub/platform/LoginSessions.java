package dev.gamehub.platform;

import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.stereotype.Component;

/** The logins of a user on all devices. */
@Component
public class LoginSessions {

    private final FindByIndexNameSessionRepository<?> sessions;

    LoginSessions(FindByIndexNameSessionRepository<?> sessions) {
        this.sessions = sessions;
    }

    /** @param name the name of the principal, which is the ID in Keycloak */
    public void endAll(String name) {
        sessions.findByPrincipalName(name).keySet().forEach(sessions::deleteById);
    }
}
