package dev.gamehub.user.invitation;

import java.util.Set;

/** What somebody who was invited may do later. */
enum InvitedRole {
    PLAYER(Set.of()),
    DEVELOPER(Set.of("DEVELOPER")),
    /** Can submit games as well, so that nobody needs two accounts. */
    ADMIN(Set.of("ADMIN", "DEVELOPER"));

    private final Set<String> additionalKeycloakRoles;

    InvitedRole(Set<String> additionalKeycloakRoles) {
        this.additionalKeycloakRoles = additionalKeycloakRoles;
    }

    /** On top of {@code PLAYER}, which Keycloak gives to every new account. */
    Set<String> getAdditionalKeycloakRoles() {
        return additionalKeycloakRoles;
    }
}
