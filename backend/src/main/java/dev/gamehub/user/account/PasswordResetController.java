package dev.gamehub.user.account;

import java.util.Objects;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** For somebody who cannot log in anymore. The code never is part of an address, which ends up in logs. */
@RestController
@RequestMapping("/api/v1/password-resets")
class PasswordResetController {

    private final PasswordResetService passwordResetService;

    PasswordResetController(PasswordResetService passwordResetService) {
        this.passwordResetService = passwordResetService;
    }

    record PasswordResetCheck(String code) {

        @Override
        public String toString() {
            return "PasswordResetCheck[hidden]";
        }
    }

    record ResetAccount(String username) {}

    record NewPassword(String code, String password) {

        /** Records print all their values, and a password must not end up in a log. */
        @Override
        public String toString() {
            return "NewPassword[hidden]";
        }
    }

    @PostMapping(path = "/check", produces = MediaType.APPLICATION_JSON_VALUE)
    ResetAccount checkReset(@RequestBody PasswordResetCheck resetCheck) {
        return new ResetAccount(passwordResetService.getUsername(parseCode(resetCheck.code())));
    }

    @PostMapping("/redeem")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@RequestBody NewPassword newPassword) {
        passwordResetService.changePassword(
                parseCode(newPassword.code()), Objects.requireNonNullElse(newPassword.password(), ""));
    }

    private static AccountCode parseCode(String code) {
        return new AccountCode(Objects.requireNonNullElse(code, ""));
    }
}
