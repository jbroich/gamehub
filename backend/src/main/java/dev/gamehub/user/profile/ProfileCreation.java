package dev.gamehub.user.profile;

import org.springframework.context.event.EventListener;
import org.springframework.security.authentication.event.AuthenticationSuccessEvent;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Component;

/**
 * Creates the profile at the first login.
 *
 * <p>Spring Security publishes the event itself after every successful login, in {@code ProviderManager}. That way,
 * the security configuration does not need to know this module. The event is handled during the login: if this fails,
 * the login fails.
 */
@Component
class ProfileCreation {

    private final ProfileService profileService;

    ProfileCreation(ProfileService profileService) {
        this.profileService = profileService;
    }

    @EventListener
    void createProfileOnLogin(AuthenticationSuccessEvent event) {
        if (event.getAuthentication().getPrincipal() instanceof OidcUser oidcUser) {
            profileService.createProfileIfMissing(oidcUser.getSubject(), oidcUser.getPreferredUsername());
        }
    }
}
