package dev.gamehub.user.account;

import java.util.Arrays;
import java.util.Comparator;
import java.util.Set;

/** What somebody may do. Each role includes the ones before it, so that nobody needs two accounts. */
public enum AccountRole {
    PLAYER(Set.of()),
    DEVELOPER(Set.of("DEVELOPER")),
    ADMIN(Set.of("ADMIN", "DEVELOPER"));

    private final Set<String> additionalKeycloakRoles;

    AccountRole(Set<String> additionalKeycloakRoles) {
        this.additionalKeycloakRoles = additionalKeycloakRoles;
    }

    /** The highest one. Whoever got their roles in Keycloak may have an unusual combination. */
    static AccountRole of(Set<String> keycloakRoles) {
        return Arrays.stream(values())
                .filter(role -> role == PLAYER || keycloakRoles.contains(role.name()))
                .max(Comparator.naturalOrder())
                .orElseThrow();
    }

    /** On top of {@code PLAYER}, which Keycloak gives to every new account. */
    public Set<String> getAdditionalKeycloakRoles() {
        return additionalKeycloakRoles;
    }
}
