package dev.gamehub.user.invitation;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Only exists until somebody uses it, an admin revokes it or it expires. */
@Entity
@Table(schema = "user_account", name = "invitation")
class Invitation {

    @Id
    private UUID id;

    @JdbcTypeCode(SqlTypes.CHAR)
    private String codeHash;

    private Instant createdAt;
    private Instant expiresAt;
    private Instant claimedAt;

    protected Invitation() {}

    Invitation(InvitationCode code, Instant createdAt, Instant expiresAt) {
        this.id = UUID.randomUUID();
        this.codeHash = code.calculateHash();
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
    }

    UUID getId() {
        return id;
    }

    Instant getCreatedAt() {
        return createdAt;
    }

    Instant getExpiresAt() {
        return expiresAt;
    }
}
