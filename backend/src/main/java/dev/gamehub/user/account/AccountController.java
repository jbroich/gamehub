package dev.gamehub.user.account;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.user.account.AccountService.AccountDetails;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/accounts")
class AccountController {

    private final AccountService accountService;
    private final PasswordResetService passwordResetService;

    AccountController(AccountService accountService, PasswordResetService passwordResetService) {
        this.accountService = accountService;
        this.passwordResetService = passwordResetService;
    }

    record RoleChange(AccountRole role) {}

    /** @param code belongs into the link. Only this answer contains it. */
    record PasswordLink(String code, Instant expiresAt) {

        @Override
        public String toString() {
            return "PasswordLink[hidden]";
        }
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    List<AccountDetails> findAccounts(Authentication authentication) {
        return accountService.findAccounts(authentication.getName());
    }

    @PutMapping("/{username}/role")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeRole(Authentication authentication, @PathVariable String username, @RequestBody RoleChange roleChange) {
        if (roleChange.role() == null) {
            throw new ProblemException(HttpStatus.BAD_REQUEST, "REQUEST_INVALID", "The new role is missing");
        }
        accountService.changeRole(authentication.getName(), username, roleChange.role());
    }

    @PostMapping(path = "/{username}/password-reset", produces = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    PasswordLink createPasswordReset(@PathVariable String username) {
        var created = passwordResetService.createReset(username);
        return new PasswordLink(created.code().value(), created.expiresAt());
    }
}
