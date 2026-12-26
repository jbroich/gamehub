package dev.gamehub.registry.game;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** A game with a permanent slug. Its name is part of the versions, because it needs an approval. */
@Entity
@Table(schema = "registry", name = "game")
class Game {

    @Id
    private UUID id;

    private String slug;
    private String description;

    /** Null once the developer deleted their account. */
    private UUID ownerUserId;

    @Enumerated(EnumType.STRING)
    private GameStatus status;

    /** The version that is played, or null if there is none. */
    private UUID activeVersionId;

    private Instant createdAt;

    protected Game() {}

    Game(String slug, Description description, UUID ownerUserId, Instant createdAt) {
        this.id = UUID.randomUUID();
        this.slug = slug;
        this.description = description.value();
        this.ownerUserId = ownerUserId;
        this.status = GameStatus.ACTIVE;
        this.createdAt = createdAt;
    }

    UUID getId() {
        return id;
    }

    String getSlug() {
        return slug;
    }

    String getDescription() {
        return description;
    }

    GameStatus getStatus() {
        return status;
    }

    UUID getActiveVersionId() {
        return activeVersionId;
    }

    boolean isOwnedBy(UUID userId) {
        return userId.equals(ownerUserId);
    }

    /** Whether everyone can see and play it. */
    boolean isPublished() {
        return status == GameStatus.ACTIVE && activeVersionId != null;
    }

    void changeDescription(Description newDescription) {
        description = newDescription.value();
    }

    void changeStatus(GameStatus newStatus) {
        status = newStatus;
    }

    /** @param versionId an approved version, or null if there is none left */
    void activateVersion(UUID versionId) {
        activeVersionId = versionId;
    }
}
