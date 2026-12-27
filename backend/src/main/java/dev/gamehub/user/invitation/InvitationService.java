package dev.gamehub.user.invitation;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.user.account.AccountCode;
import dev.gamehub.user.account.AccountRole;
import dev.gamehub.user.account.KeycloakAccounts;
import java.time.Clock;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@EnableConfigurationProperties(InvitationProperties.class)
class InvitationService {

    private final InvitationRepository invitationRepository;
    private final KeycloakAccounts keycloakAccounts;
    private final InvitationProperties properties;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    InvitationService(
            InvitationRepository invitationRepository,
            KeycloakAccounts keycloakAccounts,
            InvitationProperties properties,
            TransactionTemplate transactionTemplate,
            Clock clock) {
        this.invitationRepository = invitationRepository;
        this.keycloakAccounts = keycloakAccounts;
        this.properties = properties;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock;
    }

    /** @param code cannot be found out later, because the hub only stores its hash */
    record CreatedInvitation(Invitation invitation, AccountCode code) {}

    /**
     * @param isForGroup whether several people can use it. Then it only lasts for a short time, because such a link gets
     *     around easily.
     */
    @Transactional
    CreatedInvitation createInvitation(AccountRole role, boolean isForGroup) {
        if (isForGroup && role == AccountRole.ADMIN) {
            throw new ProblemException(
                    HttpStatus.BAD_REQUEST, "NO_ADMINS_IN_GROUPS", "An invitation for a group cannot create admins");
        }
        var now = clock.instant();
        invitationRepository.deleteExpired(now);
        var code = AccountCode.generate();
        var maxUses = isForGroup ? properties.groupSize() : 1;
        var lifetime = isForGroup ? properties.groupLifetime() : properties.lifetime();
        var invitation = new Invitation(code, role, maxUses, now, now.plus(lifetime));
        invitationRepository.save(invitation);
        return new CreatedInvitation(invitation, code);
    }

    @Transactional(readOnly = true)
    List<Invitation> findOpenInvitations() {
        return invitationRepository.findOpen(clock.instant());
    }

    /** Says so if it is too late, because then there may be an account that the admin does not expect. */
    @Transactional
    void revokeInvitation(UUID invitationId) {
        if (invitationRepository.deleteOpen(invitationId, clock.instant()) == 0) {
            throw new ProblemException(
                    HttpStatus.NOT_FOUND, "INVITATION_NOT_FOUND", "This invitation was used or has expired");
        }
    }

    @Transactional(readOnly = true)
    void requireOpenInvitation(AccountCode code) {
        if (!invitationRepository.isOpen(code.calculateHash(), clock.instant())) throw createInvalidInvitation();
    }

    /**
     * Counts the use before Keycloak creates the account, so that nobody gets more accounts out of it than intended. If
     * the hub stops in between, that use is lost.
     */
    void redeemInvitation(AccountCode code, String username, String password) {
        var codeHash = code.calculateHash();
        var role = transactionTemplate
                .execute(transaction -> claimInvitation(codeHash))
                .orElseThrow(InvitationService::createInvalidInvitation);
        try {
            keycloakAccounts.createAccount(username, password, role);
        } catch (RuntimeException exception) {
            // Another username or password may work.
            transactionTemplate.executeWithoutResult(transaction -> invitationRepository.release(codeHash));
            throw exception;
        }
        transactionTemplate.executeWithoutResult(transaction -> invitationRepository.deleteIfForOnePerson(codeHash));
    }

    /** Returns nothing if the invitation is not open anymore. */
    private Optional<AccountRole> claimInvitation(String codeHash) {
        var claimed = invitationRepository.claim(codeHash, clock.instant());
        return claimed == 0 ? Optional.empty() : Optional.of(invitationRepository.getRole(codeHash));
    }

    /** Always the same answer, whatever is wrong with the code. */
    private static ProblemException createInvalidInvitation() {
        return new ProblemException(HttpStatus.NOT_FOUND, "INVITATION_INVALID", "This invitation is not valid");
    }
}
