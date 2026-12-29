package dev.gamehub.session.lifecycle;

import jakarta.persistence.Embeddable;
import java.util.Set;

/** How one participant did in one round. */
@Embeddable
class RoundResult {

    private int placement;
    private Long score;
    private boolean finished;

    /** Null if the game reported none. */
    private String[] achievements;

    protected RoundResult() {}

    RoundResult(PlayerResult result) {
        this.placement = result.placement();
        this.score = result.score();
        this.finished = result.finished();
        this.achievements = result.achievements().isEmpty()
                ? null
                : result.achievements().stream().sorted().toArray(String[]::new);
    }

    PlayerResult toPlayerResult() {
        return new PlayerResult(placement, score, finished, achievements == null ? Set.of() : Set.of(achievements));
    }
}
