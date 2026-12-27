package dev.gamehub.user.account;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.user.account.AccountService.AccountDetails;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/accounts")
class AccountController {

    private final AccountService accountService;

    AccountController(AccountService accountService) {
        this.accountService = accountService;
    }

    record RoleChange(AccountRole role) {}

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
}
