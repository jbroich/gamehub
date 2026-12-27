package dev.gamehub.user.invitation;

import dev.gamehub.user.account.AccountCode;
import java.util.Objects;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** For somebody who was invited and has no account yet. The code never is part of an address, which ends up in logs. */
@RestController
@RequestMapping("/api/v1/invitations")
class InvitationController {

    private final InvitationService invitationService;

    InvitationController(InvitationService invitationService) {
        this.invitationService = invitationService;
    }

    record InvitationCheck(String code) {

        @Override
        public String toString() {
            return "InvitationCheck[hidden]";
        }
    }

    record AccountCreation(String code, String username, String password) {

        /** Records print all their values, and a password must not end up in a log. */
        @Override
        public String toString() {
            return "AccountCreation[hidden]";
        }
    }

    @PostMapping("/check")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void checkInvitation(@RequestBody InvitationCheck invitationCheck) {
        invitationService.requireOpenInvitation(parseCode(invitationCheck.code()));
    }

    @PostMapping("/redeem")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void redeemInvitation(@RequestBody AccountCreation accountCreation) {
        invitationService.redeemInvitation(
                parseCode(accountCreation.code()),
                Objects.requireNonNullElse(accountCreation.username(), "").strip(),
                Objects.requireNonNullElse(accountCreation.password(), ""));
    }

    private static AccountCode parseCode(String code) {
        return new AccountCode(Objects.requireNonNullElse(code, ""));
    }
}
