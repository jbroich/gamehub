package dev.gamehub.lobby.call;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;

/** Somebody who does not want others to see that they are online. */
@Entity
@Table(schema = "lobby", name = "invisible_player")
class InvisiblePlayer {

    @Id
    private UUID userId;

    protected InvisiblePlayer() {}

    UUID getUserId() {
        return userId;
    }
}
