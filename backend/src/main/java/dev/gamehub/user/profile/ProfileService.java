package dev.gamehub.user.profile;

import dev.gamehub.platform.LoginSessions;
import dev.gamehub.platform.ProblemException;
import dev.gamehub.user.AccountDeleted;
import java.time.Clock;
import java.util.Collection;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProfileService {

    private final AppUserRepository userRepository;
    private final LoginSessions loginSessions;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;

    ProfileService(
            AppUserRepository userRepository,
            LoginSessions loginSessions,
            ApplicationEventPublisher eventPublisher,
            Clock clock) {
        this.eventPublisher = eventPublisher;
        this.userRepository = userRepository;
        this.loginSessions = loginSessions;
        this.clock = clock;
    }

    /** Creates the profile at the first login. The username is only the first display name. */
    @Transactional
    void createProfileIfMissing(String keycloakSubject, String username) {
        userRepository.insertIfMissing(UUID.randomUUID(), keycloakSubject, username, clock.instant());
    }

    /** @param language null until the player or their browser has chosen one */
    record Preferences(String displayName, Language language) {}

    @Transactional(readOnly = true)
    Preferences getPreferences(String keycloakSubject) {
        var user = findUser(keycloakSubject);
        return new Preferences(user.getDisplayName(), user.getLanguage());
    }

    /** Leaves everything unchanged that is null. */
    @Transactional
    void changePreferences(String keycloakSubject, String newDisplayName, Language newLanguage) {
        var user = findUser(keycloakSubject);
        if (newDisplayName != null) user.changeDisplayName(parseDisplayName(newDisplayName));
        if (newLanguage != null) user.changeLanguage(newLanguage);
    }

    private static DisplayName parseDisplayName(String enteredName) {
        return DisplayName.parse(enteredName)
                .orElseThrow(() -> new ProblemException(
                        HttpStatus.BAD_REQUEST,
                        "DISPLAY_NAME_INVALID",
                        "A display name has 2 to 20 visible characters and at least one letter or digit"));
    }

    @Transactional(readOnly = true)
    public Map<UUID, String> findDisplayNames(Collection<UUID> userIds) {
        return userRepository.findByIdIn(userIds).stream()
                .collect(Collectors.toMap(AppUser::getId, AppUser::getDisplayName));
    }

    @Transactional(readOnly = true)
    public UUID getUserId(String keycloakSubject) {
        return findUser(keycloakSubject).getId();
    }

    @Transactional
    void deleteProfile(String keycloakSubject) {
        eventPublisher.publishEvent(new AccountDeleted(findUser(keycloakSubject).getId()));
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
