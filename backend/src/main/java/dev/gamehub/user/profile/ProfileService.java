package dev.gamehub.user.profile;

import dev.gamehub.platform.LoginSessions;
import dev.gamehub.platform.OrphanedLoginException;
import dev.gamehub.platform.ProblemException;
import dev.gamehub.user.AccountDeleted;
import dev.gamehub.user.DisplayNameChanged;
import java.time.Clock;
import java.util.Collection;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class ProfileService {

    private final AppUserRepository userRepository;
    private final LoginSessions loginSessions;
    private final ApplicationEventPublisher eventPublisher;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    ProfileService(
            AppUserRepository userRepository,
            LoginSessions loginSessions,
            ApplicationEventPublisher eventPublisher,
            TransactionTemplate transactionTemplate,
            Clock clock) {
        this.eventPublisher = eventPublisher;
        this.userRepository = userRepository;
        this.loginSessions = loginSessions;
        this.transactionTemplate = transactionTemplate;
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
        if (newDisplayName != null) {
            user.changeDisplayName(parseDisplayName(newDisplayName));
            eventPublisher.publishEvent(new DisplayNameChanged(user.getId()));
        }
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

    /** Everybody with exactly this name, no matter how they write it. Names are not unique. */
    @Transactional(readOnly = true)
    public Map<UUID, String> findUserIdsByDisplayName(String enteredName) {
        return DisplayName.parse(enteredName).stream()
                .flatMap(displayName -> userRepository.findByDisplayName(displayName.value()).stream())
                .collect(Collectors.toMap(AppUser::getId, AppUser::getDisplayName));
    }

    /** Accounts that have never logged in are missing. */
    @Transactional(readOnly = true)
    public Map<String, String> findDisplayNamesByKeycloakSubject(Collection<String> keycloakSubjects) {
        return userRepository.findByKeycloakSubjectIn(keycloakSubjects).stream()
                .collect(Collectors.toMap(AppUser::getKeycloakSubject, AppUser::getDisplayName));
    }

    @Transactional(readOnly = true)
    public UUID getUserId(String keycloakSubject) {
        return findUser(keycloakSubject).getId();
    }

    /**
     * Ends the logins after the transaction, because that needs a database connection of its own. If many requests held
     * one and waited for a second one, the whole hub would stand still. Should ending them fail, the next request does
     * it, see {@link #findUser}.
     */
    void deleteProfile(String keycloakSubject) {
        transactionTemplate.executeWithoutResult(transaction -> {
            eventPublisher.publishEvent(
                    new AccountDeleted(findUser(keycloakSubject).getId()));
            userRepository.deleteByKeycloakSubject(keycloakSubject);
        });
        loginSessions.endAllSessions(keycloakSubject);
    }

    /** Only missing if a login overlapped with the deletion on another device. The next login creates a new one. */
    private AppUser findUser(String keycloakSubject) {
        return userRepository
                .findByKeycloakSubject(keycloakSubject)
                .orElseThrow(() -> new OrphanedLoginException(keycloakSubject));
    }
}
