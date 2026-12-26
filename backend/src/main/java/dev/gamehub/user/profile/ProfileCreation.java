package dev.gamehub.user.profile;

import org.springframework.context.event.EventListener;
import org.springframework.security.authentication.event.AuthenticationSuccessEvent;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Component;

/** Part of the login: if this fails, the login fails. */
@Component
class ProfileCreation {

    private final ProfileService profiles;

    ProfileCreation(ProfileService profiles) {
        this.profiles = profiles;
    }

    @EventListener
    void onLogin(AuthenticationSuccessEvent event) {
        if (event.getAuthentication().getPrincipal() instanceof OidcUser user) {
            profiles.ensureProfile(user.getSubject(), user.getPreferredUsername());
        }
    }
}
