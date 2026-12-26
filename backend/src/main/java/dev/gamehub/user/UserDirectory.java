package dev.gamehub.user;

import dev.gamehub.user.profile.ProfileService;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** What other modules may know about users. */
@Component
public class UserDirectory {

    private final ProfileService profileService;

    UserDirectory(ProfileService profileService) {
        this.profileService = profileService;
    }

    /** The ID under which other modules refer to a user. They never store the ID from Keycloak. */
    public UUID getUserId(String keycloakSubject) {
        return profileService.getUserId(keycloakSubject);
    }
}
