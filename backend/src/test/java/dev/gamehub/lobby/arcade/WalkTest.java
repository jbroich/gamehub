package dev.gamehub.lobby.arcade;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.lobby.arcade.Walk.Place;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class WalkTest {

    private static final Instant START = Instant.parse("2026-12-31T12:00:00Z");
    private static final double WALKING_SPEED = 2;

    /** Five meters long */
    private final Walk walk = new Walk(new Place(1, 1), new Place(4, -3), START);

    @Test
    void aWalkIsStraightAndEndsAtTheTarget() {
        assertThat(walk.locate(START, WALKING_SPEED)).isEqualTo(new Place(1, 1));
        assertThat(walk.locate(START.plusMillis(1250), WALKING_SPEED)).isEqualTo(new Place(2.5, -1));
        assertThat(walk.locate(START.plusSeconds(3600), WALKING_SPEED)).isEqualTo(new Place(4, -3));
    }

    @Test
    void whoeverStandsStillStaysThere() {
        var standing = new Walk(new Place(2, 3), new Place(2, 3), START);
        assertThat(standing.locate(START, WALKING_SPEED)).isEqualTo(new Place(2, 3));
    }
}
