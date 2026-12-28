package dev.gamehub.lobby.call;

import dev.gamehub.lobby.state.LobbyProperties;
import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Who calls whom into which lobby. In memory is enough: a call is over after a few minutes anyway, and after a restart
 * of the hub, everybody can call again. {@code synchronized}, because all requests use the same maps.
 */
@Component
class GameCalls {

    /** @param declined stays until the end, so that nobody can call the same player again and again */
    record GameCall(UUID lobbyId, UUID callerUserId, Instant expiresAt, boolean declined) {}

    private final LobbyProperties properties;
    private final Clock clock;
    private final Map<UUID, Map<UUID, GameCall>> callsByUserId = new HashMap<>();

    GameCalls(LobbyProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
    }

    /** Whether it is a new one. Whoever declined has peace from the same caller, also in another lobby. */
    synchronized boolean addCall(UUID userId, UUID lobbyId, UUID callerUserId) {
        forgetExpiredCalls();
        if (hasDeclined(userId, callerUserId)) return false;
        var expiresAt = clock.instant().plus(properties.gameCallLifetime());
        return callsByUserId
                        .computeIfAbsent(userId, id -> new HashMap<>())
                        .putIfAbsent(lobbyId, new GameCall(lobbyId, callerUserId, expiresAt, false))
                == null;
    }

    synchronized boolean hasDeclined(UUID userId, UUID callerUserId) {
        forgetExpiredCalls();
        return callsByUserId.getOrDefault(userId, Map.of()).values().stream()
                .anyMatch(call -> call.declined() && call.callerUserId().equals(callerUserId));
    }

    synchronized void declineCall(UUID userId, UUID lobbyId) {
        callsByUserId
                .getOrDefault(userId, Map.of())
                .computeIfPresent(
                        lobbyId, (id, call) -> new GameCall(lobbyId, call.callerUserId(), call.expiresAt(), true));
    }

    synchronized void removeCall(UUID userId, UUID lobbyId) {
        callsByUserId.getOrDefault(userId, new HashMap<>()).remove(lobbyId);
    }

    synchronized void forgetPlayer(UUID userId) {
        callsByUserId.remove(userId);
    }

    synchronized boolean isCalled(UUID userId, UUID lobbyId) {
        return findCall(userId, lobbyId).filter(call -> !call.declined()).isPresent();
    }

    synchronized Optional<GameCall> findCall(UUID userId, UUID lobbyId) {
        forgetExpiredCalls();
        return Optional.ofNullable(callsByUserId.getOrDefault(userId, Map.of()).get(lobbyId));
    }

    /** Those that the player has not answered yet, the oldest first. */
    synchronized List<GameCall> findOpenCalls(UUID userId) {
        forgetExpiredCalls();
        return callsByUserId.getOrDefault(userId, Map.of()).values().stream()
                .filter(call -> !call.declined())
                .sorted(Comparator.comparing(GameCall::expiresAt))
                .toList();
    }

    synchronized List<UUID> findCalledPlayers(UUID lobbyId) {
        return callsByUserId.entrySet().stream()
                .filter(calls -> calls.getValue().containsKey(lobbyId))
                .map(Map.Entry::getKey)
                .toList();
    }

    private void forgetExpiredCalls() {
        var now = clock.instant();
        callsByUserId
                .values()
                .forEach(calls ->
                        calls.values().removeIf(call -> !call.expiresAt().isAfter(now)));
        callsByUserId.values().removeIf(Map::isEmpty);
    }
}
