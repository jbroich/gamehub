package dev.gamehub.lobby.state;

import jakarta.persistence.PostUpdate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

/**
 * Hibernate calls this whenever it has written a lobby. Every change increases its revision, so none is missed, no
 * matter who made it.
 */
@Component
class LobbyChangePublisher {

    private final ApplicationEventPublisher eventPublisher;

    LobbyChangePublisher(ApplicationEventPublisher eventPublisher) {
        this.eventPublisher = eventPublisher;
    }

    @PostUpdate
    void publishChange(Lobby lobby) {
        eventPublisher.publishEvent(new LobbyChanged(lobby.getId()));
    }
}
