package dev.gamehub.lobby.call;

import dev.gamehub.lobby.state.ConnectedPlayers;
import dev.gamehub.lobby.state.LobbyProperties;
import java.time.Clock;
import org.springframework.stereotype.Component;

/**
 * Remembers who has any page of the hub open right now. Whoever is in a game is not here, because it opens in the same
 * tab.
 */
@Component
public class OnlinePlayers extends ConnectedPlayers {

    OnlinePlayers(LobbyProperties properties, Clock clock) {
        super(properties, clock);
    }
}
