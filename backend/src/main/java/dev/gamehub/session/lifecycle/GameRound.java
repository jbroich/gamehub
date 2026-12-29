package dev.gamehub.session.lifecycle;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/** One of several rounds that players play in the same session. Never changes once it is stored. See ADR 032. */
@Entity
@Table(schema = "session", name = "session_round")
public class GameRound {

    @Id
    private UUID id;

    private UUID sessionId;
    private int number;
    private Instant endedAt;

    /** By their player ID, only of those who played this round. */
    @ElementCollection
    @CollectionTable(schema = "session", name = "round_result", joinColumns = @JoinColumn(name = "round_id"))
    @MapKeyColumn(name = "player_id")
    private Map<String, RoundResult> results = new HashMap<>();

    protected GameRound() {}

    GameRound(UUID sessionId, int number, Map<String, PlayerResult> resultsByPlayerId, Instant now) {
        this.id = UUID.randomUUID();
        this.sessionId = sessionId;
        this.number = number;
        this.endedAt = now;
        resultsByPlayerId.forEach((playerId, result) -> results.put(playerId, new RoundResult(result)));
    }

    public Map<String, PlayerResult> getResults() {
        return results.entrySet().stream()
                .collect(Collectors.toMap(
                        Map.Entry::getKey, result -> result.getValue().toPlayerResult()));
    }
}
