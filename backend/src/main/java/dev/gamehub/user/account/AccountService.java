package dev.gamehub.user.account;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.user.account.KeycloakAccounts.KeycloakAccount;
import dev.gamehub.user.profile.ProfileService;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/** Lets admins manage who may do what. Keycloak knows the accounts and their roles, the hub only the display names. */
@Service
class AccountService {

    private final KeycloakAccounts keycloakAccounts;
    private final ProfileService profileService;

    AccountService(KeycloakAccounts keycloakAccounts, ProfileService profileService) {
        this.keycloakAccounts = keycloakAccounts;
        this.profileService = profileService;
    }

    /**
     * @param displayName null until the first login
     * @param enabled whether they can log in. Only Keycloak can change that.
     * @param you whether it is the account of the admin who asks
     */
    record AccountDetails(
            String username, @Nullable String displayName, AccountRole role, boolean enabled, boolean you) {}

    List<AccountDetails> findAccounts(String ownKeycloakSubject) {
        var accounts = keycloakAccounts.findAccounts();
        var displayNames = profileService.findDisplayNamesByKeycloakSubject(
                accounts.stream().map(KeycloakAccount::keycloakSubject).toList());
        return accounts.stream()
                .map(account -> new AccountDetails(
                        account.username(),
                        displayNames.get(account.keycloakSubject()),
                        account.role(),
                        account.enabled(),
                        account.keycloakSubject().equals(ownKeycloakSubject)))
                .toList();
    }

    /**
     * Takes effect within a minute, also for players who are logged in, see ADR 018. Nobody changes their own role, so
     * there is always an admin left.
     */
    void changeRole(String ownKeycloakSubject, String username, AccountRole newRole) {
        var account = keycloakAccounts
                .findAccount(username)
                .orElseThrow(() ->
                        new ProblemException(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND", "There is no such account"));
        if (account.keycloakSubject().equals(ownKeycloakSubject)) {
            throw new ProblemException(HttpStatus.CONFLICT, "OWN_ROLE", "Only another admin can change your role");
        }
        keycloakAccounts.changeRole(account.keycloakSubject(), newRole);
    }
}
