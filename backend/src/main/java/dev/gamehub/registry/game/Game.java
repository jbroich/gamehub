package dev.gamehub.registry.game;

import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** A game with a permanent slug. Its name is part of the versions, because it needs an approval. */
@Entity
@EntityListeners(GameChangePublisher.class)
@Table(schema = "registry", name = "game")
public class Game {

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

    /** The active version, or the one that was active before the game lost its last one. */
    private UUID lastActiveVersionId;

    /** Whether every new image behind the tag counts as approved. */
    private boolean automaticUpdates;

    /** Why the latest image is not used, or null if there is nothing wrong with it. */
    @Enumerated(EnumType.STRING)
    private UpdateProblem updateProblem;

    private Instant createdAt;

    protected Game() {}

    public Game(String slug, Description description, UUID ownerUserId, Instant createdAt) {
        this.id = UUID.randomUUID();
        this.slug = slug;
        this.description = description.value();
        this.ownerUserId = ownerUserId;
        this.status = GameStatus.ACTIVE;
        this.createdAt = createdAt;
    }

    public UUID getId() {
        return id;
    }

    public String getSlug() {
        return slug;
    }

    public String getDescription() {
        return description;
    }

    /** Null once the developer deleted their account. */
    public UUID getOwnerUserId() {
        return ownerUserId;
    }

    public GameStatus getStatus() {
        return status;
    }

    public UUID getActiveVersionId() {
        return activeVersionId;
    }

    /** Stays when the game loses its last version. Only null if it never had one. */
    public UUID getLastActiveVersionId() {
        return lastActiveVersionId;
    }

    public boolean hasAutomaticUpdates() {
        return automaticUpdates;
    }

    /** Null if there is nothing wrong with the latest image. */
    public UpdateProblem getUpdateProblem() {
        return updateProblem;
    }

    public boolean isOwnedBy(UUID userId) {
        return userId.equals(ownerUserId);
    }

    /** Whether everyone can see and play it. */
    public boolean isPublished() {
        return status == GameStatus.ACTIVE && activeVersionId != null;
    }

    public void changeDescription(Description newDescription) {
        description = newDescription.value();
    }

    public void changeStatus(GameStatus newStatus) {
        status = newStatus;
    }

    public void changeAutomaticUpdates(boolean newAutomaticUpdates) {
        automaticUpdates = newAutomaticUpdates;
        updateProblem = null;
    }

    /** @param newUpdateProblem null if there is nothing wrong with the latest image */
    public void setUpdateProblem(UpdateProblem newUpdateProblem) {
        updateProblem = newUpdateProblem;
    }

    /** @param versionId an approved version, or null if there is none left */
    public void activateVersion(UUID versionId) {
        activeVersionId = versionId;
        if (versionId != null) lastActiveVersionId = versionId;
    }
}
