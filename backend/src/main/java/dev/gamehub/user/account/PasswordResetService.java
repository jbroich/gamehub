package dev.gamehub.user.account;

import dev.gamehub.platform.LoginSessions;
import dev.gamehub.platform.ProblemException;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * For players who forgot their password. The hub knows no email address, so an admin passes on a link. The admin never
 * learns the new password.
 */
@Service
@EnableConfigurationProperties(PasswordResetProperties.class)
class PasswordResetService {

    private final PasswordResetRepository resetRepository;
    private final KeycloakAccounts keycloakAccounts;
    private final LoginSessions loginSessions;
    private final PasswordResetProperties properties;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    PasswordResetService(
            PasswordResetRepository resetRepository,
            KeycloakAccounts keycloakAccounts,
            LoginSessions loginSessions,
            PasswordResetProperties properties,
            TransactionTemplate transactionTemplate,
            Clock clock) {
        this.resetRepository = resetRepository;
        this.keycloakAccounts = keycloakAccounts;
        this.loginSessions = loginSessions;
        this.properties = properties;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock;
    }

    /** @param code cannot be found out later, because the hub only stores its hash */
    record CreatedReset(AccountCode code, Instant expiresAt) {}

    /** The old password keeps working until somebody uses the link. */
    CreatedReset createReset(String username) {
        // Outside of the transaction, because Keycloak may take a while to answer.
        var account = keycloakAccounts.getAccount(username);
        var code = AccountCode.generate();
        var now = clock.instant();
        var expiresAt = now.plus(properties.lifetime());
        transactionTemplate.executeWithoutResult(transaction -> {
            resetRepository.deleteExpired(now);
            resetRepository.replace(account.keycloakSubject(), code.calculateHash(), expiresAt);
        });
        return new CreatedReset(code, expiresAt);
    }

    /** Whoever has the link may see whose account it is for. */
    String getUsername(AccountCode code) {
        return findOpenReset(code)
                .flatMap(keycloakAccounts::findUsername)
                .orElseThrow(PasswordResetService::createInvalidReset);
    }

    /** Ends all logins, because somebody else may have known the old password. */
    void changePassword(AccountCode code, String newPassword) {
        var codeHash = code.calculateHash();
        var keycloakSubject = transactionTemplate
                .execute(transaction -> claimReset(codeHash))
                .orElseThrow(PasswordResetService::createInvalidReset);
        try {
            keycloakAccounts.changePassword(keycloakSubject, newPassword);
        } catch (RuntimeException exception) {
            // Another password may work.
            transactionTemplate.executeWithoutResult(transaction -> resetRepository.release(codeHash));
            throw exception;
        }
        transactionTemplate.executeWithoutResult(transaction -> resetRepository.deleteUsed(codeHash));
        loginSessions.endAllSessions(keycloakSubject);
    }

    private Optional<String> findOpenReset(AccountCode code) {
        return resetRepository.findOpen(code.calculateHash(), clock.instant());
    }

    /** Returns nothing if the link does not work anymore. Otherwise, the ID of the account in Keycloak. */
    private Optional<String> claimReset(String codeHash) {
        var now = clock.instant();
        var keycloakSubject = resetRepository.findOpen(codeHash, now);
        return resetRepository.claim(codeHash, now) == 0 ? Optional.empty() : keycloakSubject;
    }

    /** Always the same answer, whatever is wrong with the code. */
    private static ProblemException createInvalidReset() {
        return new ProblemException(HttpStatus.NOT_FOUND, "PASSWORD_LINK_INVALID", "This link is not valid");
    }
}
