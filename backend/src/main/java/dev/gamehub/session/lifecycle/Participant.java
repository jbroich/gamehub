package dev.gamehub.session.lifecycle;

import jakarta.persistence.Embeddable;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;

/** A player who was in the lobby when the session started. Only {@link GameSession} changes it. */
@Embeddable
public class Participant {

    /** Null once the player deleted their account. */
    private UUID userId;

    /** As it was at the start. Null once the player deleted their account. */
    private String displayName;

    private boolean host;
    private boolean accessRevoked;

    /** Null until the player entered the game. */
    private Instant joinedAt;

    /** Null unless the session is completed with a result of its own and not only with rounds. */
    private Integer placement;

    private Long score;
    private Boolean finished;

    /** Null if the game reported none. */
    private String[] achievements;

    protected Participant() {}

    Participant(UUID userId, String displayName, boolean host) {
        this.userId = userId;
        this.displayName = displayName;
        this.host = host;
    }

    void revokeAccess() {
        accessRevoked = true;
    }

    void recordEntry(Instant now) {
        if (joinedAt == null) joinedAt = now;
    }

    void recordResult(PlayerResult result) {
        placement = result.placement();
        score = result.score();
        finished = result.finished();
        achievements = result.achievements().isEmpty()
                ? null
                : result.achievements().stream().sorted().toArray(String[]::new);
    }

    boolean hasResult() {
        return placement != null;
    }

    /** Only if there is one. */
    PlayerResult getResult() {
        return new PlayerResult(placement, score, finished, achievements == null ? Set.of() : Set.of(achievements));
    }

    /** Null once the player deleted their account. */
    public UUID getUserId() {
        return userId;
    }

    /** Null once the player deleted their account. */
    public String getDisplayName() {
        return displayName;
    }

    public boolean isHost() {
        return host;
    }

    public boolean isAccessRevoked() {
        return accessRevoked;
    }

    public Instant getJoinedAt() {
        return joinedAt;
    }
}
