package dev.gamehub.user.profile;

import dev.gamehub.platform.LoginSessions;
import dev.gamehub.platform.ProblemException;
import java.time.Clock;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ProfileService {

    private final AppUserRepository users;
    private final LoginSessions sessions;
    private final Clock clock;

    ProfileService(AppUserRepository users, LoginSessions sessions, Clock clock) {
        this.users = users;
        this.sessions = sessions;
        this.clock = clock;
    }

    /** Creates the profile at the first login. The username is only the first display name. */
    @Transactional
    void ensureProfile(String subject, String username) {
        users.insertIfMissing(UUID.randomUUID(), subject, username, clock.instant());
    }

    @Transactional(readOnly = true)
    String displayName(String subject) {
        return find(subject).displayName();
    }

    @Transactional
    void rename(String subject, String text) {
        var name = DisplayName.parse(text)
                .orElseThrow(() -> new ProblemException(
                        HttpStatus.BAD_REQUEST,
                        "DISPLAY_NAME_INVALID",
                        "A display name has 2 to 20 visible characters and at least one letter or digit"));
        find(subject).rename(name);
    }

    @Transactional
    void delete(String subject) {
        users.deleteByKeycloakSubject(subject);
        sessions.endAll(subject);
    }

    /** Only missing if a login overlapped with the deletion on another device. The next login creates a new one. */
    private AppUser find(String subject) {
        return users.findByKeycloakSubject(subject).orElseThrow(() -> {
            sessions.endAll(subject);
            return new ProblemException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Not logged in");
        });
    }
}
