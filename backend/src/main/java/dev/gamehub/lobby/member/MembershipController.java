package dev.gamehub.lobby.member;

import dev.gamehub.lobby.state.LobbyDetails;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
class MembershipController {

    private final MembershipService membershipService;

    MembershipController(MembershipService membershipService) {
        this.membershipService = membershipService;
    }

    /** @param leaveCurrentLobby null is the same as false */
    record LobbyCreation(
            String gameSlug,
            @Nullable Boolean leaveCurrentLobby,
            @Nullable Boolean privateLobby) {}

    /** @param leaveCurrentLobby null is the same as false */
    record LobbyEntry(String inviteCode, @Nullable Boolean leaveCurrentLobby) {}

    /** @param leaveCurrentLobby null is the same as false */
    record PublicLobbyEntry(@Nullable Boolean leaveCurrentLobby) {}

    record ReadyChange(boolean ready) {}

    @PostMapping(path = "/lobbies", produces = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    LobbyDetails createLobby(Authentication authentication, @RequestBody LobbyCreation lobbyCreation) {
        var mayLeaveCurrentLobby = Boolean.TRUE.equals(lobbyCreation.leaveCurrentLobby());
        return membershipService.createLobby(
                authentication.getName(),
                lobbyCreation.gameSlug(),
                mayLeaveCurrentLobby,
                Boolean.TRUE.equals(lobbyCreation.privateLobby()));
    }

    @PostMapping(path = "/lobbies/join", produces = MediaType.APPLICATION_JSON_VALUE)
    LobbyDetails joinLobby(Authentication authentication, @RequestBody LobbyEntry lobbyEntry) {
        var mayLeaveCurrentLobby = Boolean.TRUE.equals(lobbyEntry.leaveCurrentLobby());
        return membershipService.joinLobby(authentication.getName(), lobbyEntry.inviteCode(), mayLeaveCurrentLobby);
    }

    @PostMapping(path = "/lobbies/{lobbyId}/join", produces = MediaType.APPLICATION_JSON_VALUE)
    LobbyDetails joinPublicLobby(
            Authentication authentication, @PathVariable UUID lobbyId, @RequestBody PublicLobbyEntry lobbyEntry) {
        var mayLeaveCurrentLobby = Boolean.TRUE.equals(lobbyEntry.leaveCurrentLobby());
        return membershipService.joinPublicLobby(authentication.getName(), lobbyId, mayLeaveCurrentLobby);
    }

    @GetMapping(path = "/me/lobby", produces = MediaType.APPLICATION_JSON_VALUE)
    LobbyDetails getCurrentLobby(Authentication authentication) {
        return membershipService.getCurrentLobby(authentication.getName());
    }

    @GetMapping(path = "/lobbies/{lobbyId}", produces = MediaType.APPLICATION_JSON_VALUE)
    LobbyDetails getLobby(Authentication authentication, @PathVariable UUID lobbyId) {
        return membershipService.getLobby(authentication.getName(), lobbyId);
    }

    @PutMapping("/lobbies/{lobbyId}/members/me/ready")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeReady(Authentication authentication, @PathVariable UUID lobbyId, @RequestBody ReadyChange readyChange) {
        membershipService.changeReady(authentication.getName(), lobbyId, readyChange.ready());
    }

    @DeleteMapping("/lobbies/{lobbyId}/members/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void leaveLobby(Authentication authentication, @PathVariable UUID lobbyId) {
        membershipService.leaveLobby(authentication.getName(), lobbyId);
    }
}
