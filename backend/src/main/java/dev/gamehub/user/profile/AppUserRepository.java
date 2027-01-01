package dev.gamehub.user.profile;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface AppUserRepository extends Repository<AppUser, UUID> {

    List<AppUser> findByIdIn(Collection<UUID> ids);

    @Query("select appUser from AppUser appUser where lower(appUser.displayName) = lower(:displayName)")
    List<AppUser> findByDisplayName(String displayName);

    List<AppUser> findByKeycloakSubjectIn(Collection<String> keycloakSubjects);

    Optional<AppUser> findByKeycloakSubject(String keycloakSubject);

    /** Does nothing if the user exists, even if both logins happen at the same time. */
    @Modifying
    @Query(nativeQuery = true, value = """
            insert into user_account.app_user (id, keycloak_subject, display_name, created_at)
            values (:id, :keycloakSubject, :displayName, :createdAt)
            on conflict (keycloak_subject) do nothing""")
    void insertIfMissing(UUID id, String keycloakSubject, String displayName, Instant createdAt);

    void deleteByKeycloakSubject(String keycloakSubject);
}
