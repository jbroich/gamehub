package dev.gamehub.user.profile;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.DynamicUpdate;

/** Deliberately without email address and real name, see ADR 017. */
@Entity
// Only writes what has changed. Otherwise two changes at the same time could undo each other.
@DynamicUpdate
@Table(schema = "user_account", name = "app_user")
class AppUser {

    @Id
    private UUID id;

    private String keycloakSubject;
    private String displayName;
    private Instant createdAt;

    /** Null until the player or their browser has chosen one. */
    @Enumerated(EnumType.STRING)
    private Language language;

    protected AppUser() {}

    UUID getId() {
        return id;
    }

    String getKeycloakSubject() {
        return keycloakSubject;
    }

    String getDisplayName() {
        return displayName;
    }

    Language getLanguage() {
        return language;
    }

    void changeLanguage(Language newLanguage) {
        language = newLanguage;
    }

    void changeDisplayName(DisplayName newDisplayName) {
        displayName = newDisplayName.value();
    }
}
