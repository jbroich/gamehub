package dev.gamehub.user.invitation;

import dev.gamehub.user.account.AccountCode;
import dev.gamehub.user.account.AccountRole;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** For one person or for a group. Only exists until it is used up, an admin revokes it or it expires. */
@Entity
@Table(schema = "user_account", name = "invitation")
class Invitation {

    @Id
    private UUID id;

    @JdbcTypeCode(SqlTypes.CHAR)
    private String codeHash;

    @Enumerated(EnumType.STRING)
    private AccountRole role;

    private Instant createdAt;
    private Instant expiresAt;
    private int maxUses;
    private int useCount;

    protected Invitation() {}

    Invitation(AccountCode code, AccountRole role, int maxUses, Instant createdAt, Instant expiresAt) {
        this.id = UUID.randomUUID();
        this.codeHash = code.calculateHash();
        this.role = role;
        this.maxUses = maxUses;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
    }

    UUID getId() {
        return id;
    }

    AccountRole getRole() {
        return role;
    }

    Instant getCreatedAt() {
        return createdAt;
    }

    Instant getExpiresAt() {
        return expiresAt;
    }

    /** How many accounts it is good for. */
    int getMaxUses() {
        return maxUses;
    }

    int getUseCount() {
        return useCount;
    }
}
