package dev.gamehub.statistics.leaderboard;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.session.CompletedSession;
import dev.gamehub.session.CompletedSession.PlacedPlayer;
import dev.gamehub.statistics.leaderboard.Standings.Standing;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class StandingsTest {

    private static final UUID MIA = UUID.randomUUID();
    private static final UUID JONAS = UUID.randomUUID();
    private static final UUID LEA = UUID.randomUUID();
    private static final UUID TOM = UUID.randomUUID();

    private static CompletedSession createSession(PlacedPlayer... players) {
        return new CompletedSession(UUID.randomUUID(), UUID.randomUUID(), Instant.EPOCH, List.of(players));
    }

    private static PlacedPlayer place(int placement, UUID userId) {
        return new PlacedPlayer(userId, placement, Set.of());
    }

    @Test
    void everyBeatenOpponentIsAPoint() {
        var session = createSession(place(3, LEA), place(1, MIA), place(4, TOM), place(2, JONAS));

        assertThat(Standings.calculate(List.of(session)))
                .containsExactly(
                        new Standing(MIA, 3, 1, 1),
                        new Standing(JONAS, 2, 0, 1),
                        new Standing(LEA, 1, 0, 1),
                        new Standing(TOM, 0, 0, 1));
    }

    @Test
    void severalSessionsAddUp() {
        var duel = createSession(place(1, JONAS), place(2, MIA));
        var group = createSession(place(1, MIA), place(2, JONAS), place(3, LEA));

        assertThat(Standings.calculate(List.of(duel, group, duel)))
                .containsExactly(new Standing(JONAS, 3, 2, 3), new Standing(MIA, 2, 1, 3), new Standing(LEA, 0, 0, 1));
    }

    @Test
    void nobodyBeatsAnEqual() {
        var session = createSession(place(1, MIA), place(1, JONAS), place(3, LEA));

        assertThat(Standings.calculate(List.of(session)))
                .containsExactlyInAnyOrder(
                        new Standing(MIA, 1, 1, 1), new Standing(JONAS, 1, 1, 1), new Standing(LEA, 0, 0, 1));
    }

    /** A game that everybody wins or loses together. */
    @Test
    void withoutOpponentsThereIsNoWin() {
        var session = createSession(place(1, MIA), place(1, JONAS));

        assertThat(Standings.calculate(List.of(session)))
                .containsExactlyInAnyOrder(new Standing(MIA, 0, 0, 1), new Standing(JONAS, 0, 0, 1));
    }

    @Test
    void playingAloneDoesNotCount() {
        assertThat(Standings.calculate(List.of(createSession(place(1, MIA))))).isEmpty();
    }

    @Test
    void whoeverDeletedTheirAccountWasStillBeaten() {
        var session = createSession(place(1, MIA), place(2, null));

        assertThat(Standings.calculate(List.of(session))).containsExactly(new Standing(MIA, 1, 1, 1));
    }
}
