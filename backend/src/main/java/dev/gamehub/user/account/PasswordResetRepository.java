package dev.gamehub.user.account;

import java.time.Instant;
import java.util.Optional;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface PasswordResetRepository extends Repository<PasswordReset, String> {

    /** The link that was created before stops working. */
    @Modifying
    @Query(nativeQuery = true, value = """
            insert into user_account.password_reset (keycloak_subject, code_hash, expires_at)
            values (:keycloakSubject, :codeHash, :expiresAt)
            on conflict (keycloak_subject)
                do update set code_hash = :codeHash, expires_at = :expiresAt, claimed_at = null""")
    void replace(String keycloakSubject, String codeHash, Instant expiresAt);

    @Query("""
            select passwordReset.keycloakSubject from PasswordReset passwordReset
            where passwordReset.codeHash = :codeHash and passwordReset.claimedAt is null
                and passwordReset.expiresAt > :now""")
    Optional<String> findOpen(String codeHash, Instant now);

    /** Of several requests at the same time, only one gets a 1. */
    @Modifying
    @Query("""
            update PasswordReset passwordReset set passwordReset.claimedAt = :now
            where passwordReset.codeHash = :codeHash and passwordReset.claimedAt is null
                and passwordReset.expiresAt > :now""")
    int claim(String codeHash, Instant now);

    @Modifying
    @Query(
            "update PasswordReset passwordReset set passwordReset.claimedAt = null where passwordReset.codeHash = :codeHash")
    void release(String codeHash);

    @Modifying
    @Query("delete from PasswordReset passwordReset where passwordReset.codeHash = :codeHash")
    void deleteUsed(String codeHash);

    @Modifying
    @Query("delete from PasswordReset passwordReset where passwordReset.expiresAt <= :now")
    void deleteExpired(Instant now);
}
