package dev.gamehub.lobby.cleanup;

import dev.gamehub.lobby.state.LobbyLocks;
import dev.gamehub.lobby.state.LobbyProperties;
import dev.gamehub.lobby.state.LobbyRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** Closes lobbies that everyone has forgotten about. */
@Component
class InactivityCleanup {

    private final LobbyRepository lobbyRepository;
    private final LobbyLocks lobbyLocks;
    private final LobbyProperties properties;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    InactivityCleanup(
            LobbyRepository lobbyRepository,
            LobbyLocks lobbyLocks,
            LobbyProperties properties,
            TransactionTemplate transactionTemplate,
            Clock clock) {
        this.lobbyRepository = lobbyRepository;
        this.lobbyLocks = lobbyLocks;
        this.properties = properties;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock;
    }

    /** Spring calls this again and again, always after the configured pause. */
    @Scheduled(fixedDelayString = "${gamehub.lobby.inactivity-check-interval}")
    void closeInactiveLobbies() {
        var latestActivity = clock.instant().minus(properties.inactivityLimit());
        // One transaction each, so that nobody waits for more than their own lobby.
        for (var lobbyId : lobbyRepository.findIdsInactiveSince(latestActivity)) {
            transactionTemplate.executeWithoutResult(transaction -> closeIfInactive(lobbyId, latestActivity));
        }
    }

    /** Checks again, because somebody may have changed the lobby in the meantime. */
    private void closeIfInactive(UUID lobbyId, Instant latestActivity) {
        lobbyLocks
                .lockLobby(lobbyId)
                .filter(lobby -> lobby.isInactiveSince(latestActivity))
                .ifPresent(lobby -> lobby.close(clock.instant()));
    }
}
