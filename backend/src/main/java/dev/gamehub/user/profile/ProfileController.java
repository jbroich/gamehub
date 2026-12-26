package dev.gamehub.user.profile;

import jakarta.servlet.http.HttpServletRequest;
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

    private final ProfileService profiles;

    ProfileController(ProfileService profiles) {
        this.profiles = profiles;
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
    Profile show(Authentication user, CsrfToken csrf) {
        return new Profile(
                profiles.displayName(user.getName()),
                user.getAuthorities().stream()
                        .map(GrantedAuthority::getAuthority)
                        .map(authority -> Role.valueOf(authority.substring("ROLE_".length())))
                        .sorted()
                        .toList(),
                new Csrf(csrf.getHeaderName(), csrf.getToken()));
    }

    @PatchMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void change(Authentication user, @RequestBody ProfileChange change) {
        profiles.rename(user.getName(), change.displayName());
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(Authentication user, HttpServletRequest request) {
        profiles.delete(user.getName());
        request.getSession().invalidate();
    }
}
