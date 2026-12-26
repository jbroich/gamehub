package dev.gamehub.registry.game;

import dev.gamehub.registry.GameChanged;
import jakarta.persistence.PostPersist;
import jakarta.persistence.PostUpdate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

/** Hibernate calls this whenever it has written a game or its image, so that no change can be forgotten. */
@Component
class GameChangePublisher {

    private final ApplicationEventPublisher eventPublisher;

    GameChangePublisher(ApplicationEventPublisher eventPublisher) {
        this.eventPublisher = eventPublisher;
    }

    /** Only one method, because JPA allows no more for the same annotation. */
    @PostPersist
    @PostUpdate
    void publishChange(Object writtenEntity) {
        var gameId = switch (writtenEntity) {
            case Game game -> game.getId();
            case GameImage image -> image.getGameId();
            default -> throw new IllegalArgumentException("Not part of a game: " + writtenEntity.getClass());
        };
        eventPublisher.publishEvent(new GameChanged(gameId));
    }
}
