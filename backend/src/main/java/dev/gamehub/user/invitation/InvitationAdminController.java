package dev.gamehub.user.invitation;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/invitations")
class InvitationAdminController {

    private final InvitationService invitationService;

    InvitationAdminController(InvitationService invitationService) {
        this.invitationService = invitationService;
    }

    record InvitationDetails(UUID id, Instant createdAt, Instant expiresAt) {

        static InvitationDetails of(Invitation invitation) {
            return new InvitationDetails(invitation.getId(), invitation.getCreatedAt(), invitation.getExpiresAt());
        }
    }

    /** @param code belongs into the link. Only this answer contains it. */
    record NewInvitation(InvitationDetails invitation, String code) {

        @Override
        public String toString() {
            return "NewInvitation[" + invitation + "]";
        }
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    List<InvitationDetails> findOpenInvitations() {
        return invitationService.findOpenInvitations().stream()
                .map(InvitationDetails::of)
                .toList();
    }

    @PostMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    NewInvitation createInvitation() {
        var created = invitationService.createInvitation();
        return new NewInvitation(
                InvitationDetails.of(created.invitation()), created.code().value());
    }

    @DeleteMapping("/{invitationId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revokeInvitation(@PathVariable UUID invitationId) {
        invitationService.revokeInvitation(invitationId);
    }
}
