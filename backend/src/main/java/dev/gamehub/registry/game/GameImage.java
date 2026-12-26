package dev.gamehub.registry.game;

import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** The preview image in the catalog. */
@Entity
@EntityListeners(GameChangePublisher.class)
@Table(schema = "registry", name = "game_image")
public class GameImage {

    @Id
    private UUID gameId;

    private String contentType;
    private byte[] data;
    private Instant updatedAt;

    protected GameImage() {}

    public GameImage(UUID gameId, PreviewImage previewImage, Instant updatedAt) {
        this.gameId = gameId;
        this.contentType = previewImage.contentType();
        this.data = previewImage.content();
        this.updatedAt = updatedAt;
    }

    public UUID getGameId() {
        return gameId;
    }

    public String getContentType() {
        return contentType;
    }

    public byte[] getData() {
        return data;
    }
}
