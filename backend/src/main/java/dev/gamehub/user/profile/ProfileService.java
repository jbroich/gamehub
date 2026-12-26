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

    private final AppUserRepository userRepository;
    private final LoginSessions loginSessions;
    private final Clock clock;

    ProfileService(AppUserRepository userRepository, LoginSessions loginSessions, Clock clock) {
        this.userRepository = userRepository;
        this.loginSessions = loginSessions;
        this.clock = clock;
    }

    /** Creates the profile at the first login. The username is only the first display name. */
    @Transactional
    void createProfileIfMissing(String keycloakSubject, String username) {
        userRepository.insertIfMissing(UUID.randomUUID(), keycloakSubject, username, clock.instant());
    }

    @Transactional(readOnly = true)
    String getDisplayName(String keycloakSubject) {
        return findUser(keycloakSubject).getDisplayName();
    }

    @Transactional
    void changeDisplayName(String keycloakSubject, String newDisplayName) {
        var displayName = DisplayName.parse(newDisplayName)
                .orElseThrow(() -> new ProblemException(
                        HttpStatus.BAD_REQUEST,
                        "DISPLAY_NAME_INVALID",
                        "A display name has 2 to 20 visible characters and at least one letter or digit"));
        findUser(keycloakSubject).changeDisplayName(displayName);
    }

    @Transactional
    void deleteProfile(String keycloakSubject) {
        userRepository.deleteByKeycloakSubject(keycloakSubject);
        loginSessions.endAllSessions(keycloakSubject);
    }

    /** Only missing if a login overlapped with the deletion on another device. The next login creates a new one. */
    private AppUser findUser(String keycloakSubject) {
        return userRepository.findByKeycloakSubject(keycloakSubject).orElseThrow(() -> {
            loginSessions.endAllSessions(keycloakSubject);
            return new ProblemException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Not logged in");
        });
    }
}
