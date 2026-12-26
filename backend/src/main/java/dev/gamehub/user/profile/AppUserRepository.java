package dev.gamehub.user.profile;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface AppUserRepository extends Repository<AppUser, UUID> {

    Optional<AppUser> findByKeycloakSubject(String subject);

    /** Does nothing if the user exists, even if both logins happen at the same time. */
    @Modifying
    @Query(nativeQuery = true, value = """
            insert into user_account.app_user (id, keycloak_subject, display_name, created_at)
            values (:id, :subject, :name, :now)
            on conflict (keycloak_subject) do nothing""")
    void insertIfMissing(UUID id, String subject, String name, Instant now);

    void deleteByKeycloakSubject(String subject);
}
