package dev.gamehub.user.account;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Only exists until somebody uses it, a new one replaces it or it expires. */
@Entity
@Table(schema = "user_account", name = "password_reset")
class PasswordReset {

    @Id
    private String keycloakSubject;

    @JdbcTypeCode(SqlTypes.CHAR)
    private String codeHash;

    private Instant expiresAt;
    private Instant claimedAt;

    protected PasswordReset() {}
}
