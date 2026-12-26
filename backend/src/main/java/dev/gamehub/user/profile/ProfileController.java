package dev.gamehub.user.profile;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/me")
class ProfileController {

    private final ProfileService profileService;

    ProfileController(ProfileService profileService) {
        this.profileService = profileService;
    }

    /** @param csrf has to be sent as a header with every change */
    record Profile(String displayName, List<Role> roles, Csrf csrf) {}

    enum Role {
        PLAYER,
        DEVELOPER,
        ADMIN
    }

    record Csrf(String headerName, String token) {}

    record ProfileChange(String displayName) {}

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    Profile getProfile(Authentication authentication, CsrfToken csrfToken) {
        var keycloakSubject = authentication.getName();
        return new Profile(
                profileService.getDisplayName(keycloakSubject),
                authentication.getAuthorities().stream()
                        .map(GrantedAuthority::getAuthority)
                        .map(authority -> Role.valueOf(authority.substring("ROLE_".length())))
                        .sorted()
                        .toList(),
                new Csrf(csrfToken.getHeaderName(), csrfToken.getToken()));
    }

    @PatchMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeProfile(Authentication authentication, @RequestBody ProfileChange profileChange) {
        var keycloakSubject = authentication.getName();
        profileService.changeDisplayName(keycloakSubject, profileChange.displayName());
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteProfile(Authentication authentication) {
        var keycloakSubject = authentication.getName();
        profileService.deleteProfile(keycloakSubject);
    }
}
