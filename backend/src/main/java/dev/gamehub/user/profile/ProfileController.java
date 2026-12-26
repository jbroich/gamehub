package dev.gamehub.user.profile;

import java.util.List;
import org.jspecify.annotations.Nullable;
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

    /**
     * @param language null until the player or their browser has chosen one
     * @param csrf has to be sent as a header with every change
     */
    record Profile(String displayName, @Nullable Language language, List<Role> roles, Csrf csrf) {}

    enum Role {
        PLAYER,
        DEVELOPER,
        ADMIN
    }

    record Csrf(String headerName, String token) {}

    /** Whatever is null stays as it is. */
    record ProfileChange(
            @Nullable String displayName, @Nullable Language language) {}

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    Profile getProfile(Authentication authentication, CsrfToken csrfToken) {
        var keycloakSubject = authentication.getName();
        var preferences = profileService.getPreferences(keycloakSubject);
        return new Profile(
                preferences.displayName(),
                preferences.language(),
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
        profileService.changePreferences(keycloakSubject, profileChange.displayName(), profileChange.language());
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteProfile(Authentication authentication) {
        var keycloakSubject = authentication.getName();
        profileService.deleteProfile(keycloakSubject);
    }
}
