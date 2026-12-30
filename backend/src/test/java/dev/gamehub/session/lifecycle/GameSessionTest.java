package dev.gamehub.session.lifecycle;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.groups.Tuple.tuple;

import dev.gamehub.session.EndReason;
import dev.gamehub.session.SessionStatus;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.EnumSource.Mode;

/** The states and transitions of ARCHITECTURE.md 5.1. */
class GameSessionTest {

    private static final Instant CREATED_AT = Instant.parse("2027-01-10T19:00:00Z");
    private static final Instant LATER = CREATED_AT.plusSeconds(10);
    private static final Instant MUCH_LATER = CREATED_AT.plusSeconds(600);

    private static final UUID MIA = UUID.randomUUID();
    private static final UUID JONAS = UUID.randomUUID();

    private static GameSession createSession() {
        return new GameSession(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "sample-game",
                MIA,
                Map.of(MIA, "Mia", JONAS, "Jonas"),
                CREATED_AT,
                CREATED_AT.plus(Duration.ofHours(1)));
    }

    private static GameSession createSession(SessionStatus status) {
        var session = createSession();
        if (status == SessionStatus.FAILED) session.fail(EndReason.START_TIMEOUT, LATER);
        if (status == SessionStatus.RUNNING || status == SessionStatus.COMPLETED || status == SessionStatus.ABORTED) {
            session.markRunning(LATER);
        }
        if (status == SessionStatus.COMPLETED) session.complete(createResults(session), LATER);
        if (status == SessionStatus.ABORTED) session.abort(EndReason.HEARTBEAT_LOST, LATER);
        assertThat(session.getStatus()).isEqualTo(status);
        return session;
    }

    /** Mia wins, Jonas left early. */
    private static Map<String, PlayerResult> createResults(GameSession session) {
        return Map.of(
                session.findPlayerId(MIA).orElseThrow(),
                new PlayerResult(1, 1200L, true, Set.of("all-correct")),
                session.findPlayerId(JONAS).orElseThrow(),
                new PlayerResult(2, null, false, Set.of()));
    }

    private static void assertRefused(GameSession session, Runnable transition) {
        var statusBefore = session.getStatus();
        var endReasonBefore = session.getEndReason();
        var endedAtBefore = session.getEndedAt();

        assertThatThrownBy(transition::run).isInstanceOf(IllegalStateException.class);

        assertThat(session.getStatus()).isEqualTo(statusBefore);
        assertThat(session.getEndReason()).isEqualTo(endReasonBefore);
        assertThat(session.getEndedAt()).isEqualTo(endedAtBefore);
    }

    @Test
    void aNewSessionIsStartingWithEveryoneFromTheLobby() {
        var session = createSession();

        assertThat(session.getStatus()).isEqualTo(SessionStatus.STARTING);
        assertThat(session.isEnded()).isFalse();
        assertThat(session.getParticipants().values())
                .extracting(Participant::getUserId, Participant::getDisplayName, Participant::isHost)
                .containsExactlyInAnyOrder(tuple(MIA, "Mia", true), tuple(JONAS, "Jonas", false));
    }

    @Test
    void everySessionHasNewPlayerIdsThatSayNothingAboutTheUser() {
        var firstPlayerId = createSession().findPlayerId(MIA).orElseThrow();
        var secondPlayerId = createSession().findPlayerId(MIA).orElseThrow();

        assertThat(firstPlayerId).isNotEqualTo(secondPlayerId).hasSizeBetween(10, 64);
        assertThat(firstPlayerId)
                .doesNotContain(MIA.toString())
                .doesNotContain(MIA.toString().replace("-", ""));
    }

    @Test
    void aReadyInstanceMakesTheSessionRun() {
        var session = createSession();

        session.markRunning(LATER);

        assertThat(session.getStatus()).isEqualTo(SessionStatus.RUNNING);
        assertThat(session.isEnded()).isFalse();
    }

    @ParameterizedTest
    @EnumSource(
            value = SessionStatus.class,
            names = {"STARTING"},
            mode = Mode.EXCLUDE)
    void onlyAStartingSessionStartsToRun(SessionStatus status) {
        var session = createSession(status);

        assertRefused(session, () -> session.markRunning(MUCH_LATER));
    }

    @ParameterizedTest
    @EnumSource(
            value = EndReason.class,
            names = {"CAPACITY_EXHAUSTED", "IMAGE_UNAVAILABLE", "START_TIMEOUT", "INSTANCE_CRASHED"})
    void aStartingSessionFails(EndReason reason) {
        var session = createSession();

        session.fail(reason, LATER);

        assertThat(session.getStatus()).isEqualTo(SessionStatus.FAILED);
        assertThat(session.getEndReason()).isEqualTo(reason);
        assertThat(session.getEndedAt()).isEqualTo(LATER);
        assertThat(session.isEnded()).isTrue();
    }

    @ParameterizedTest
    @EnumSource(
            value = EndReason.class,
            names = {"CAPACITY_EXHAUSTED", "IMAGE_UNAVAILABLE", "START_TIMEOUT", "INSTANCE_CRASHED"},
            mode = Mode.EXCLUDE)
    void aStartDoesNotFailForAReasonThatNeedsARunningGame(EndReason reason) {
        var session = createSession();

        assertRefused(session, () -> session.fail(reason, LATER));
    }

    @ParameterizedTest
    @EnumSource(
            value = SessionStatus.class,
            names = {"STARTING"},
            mode = Mode.EXCLUDE)
    void onlyAStartingSessionFails(SessionStatus status) {
        var session = createSession(status);

        assertRefused(session, () -> session.fail(EndReason.INSTANCE_CRASHED, MUCH_LATER));
    }

    @ParameterizedTest
    @EnumSource(
            value = EndReason.class,
            names = {"CANCELLED_BY_HOST", "CANCELLED_BY_ADMIN"})
    void aStartingSessionCanBeCancelled(EndReason reason) {
        var session = createSession();

        session.abort(reason, LATER);

        assertThat(session.getStatus()).isEqualTo(SessionStatus.ABORTED);
        assertThat(session.getEndReason()).isEqualTo(reason);
        assertThat(session.getEndedAt()).isEqualTo(LATER);
    }

    @ParameterizedTest
    @EnumSource(
            value = EndReason.class,
            names = {"CANCELLED_BY_HOST", "CANCELLED_BY_ADMIN"},
            mode = Mode.EXCLUDE)
    void aStartingSessionIsOnlyAbortedByCancelling(EndReason reason) {
        var session = createSession();

        assertRefused(session, () -> session.abort(reason, LATER));
    }

    @ParameterizedTest
    @EnumSource(
            value = EndReason.class,
            names = {
                "INSTANCE_CRASHED",
                "HEARTBEAT_LOST",
                "MAX_DURATION_REACHED",
                "NOBODY_JOINED",
                "CANCELLED_BY_HOST",
                "CANCELLED_BY_ADMIN"
            })
    void aRunningSessionIsAborted(EndReason reason) {
        var session = createSession(SessionStatus.RUNNING);

        session.abort(reason, MUCH_LATER);

        assertThat(session.getStatus()).isEqualTo(SessionStatus.ABORTED);
        assertThat(session.getEndReason()).isEqualTo(reason);
        assertThat(session.getEndedAt()).isEqualTo(MUCH_LATER);
        assertThat(session.findResult()).isEmpty();
    }

    @ParameterizedTest
    @EnumSource(
            value = EndReason.class,
            names = {"CAPACITY_EXHAUSTED", "IMAGE_UNAVAILABLE", "START_TIMEOUT", "ABORTED_BY_GAME"})
    void aRunningSessionIsNotAbortedForAReasonOfTheStartOrOfTheGame(EndReason reason) {
        var session = createSession(SessionStatus.RUNNING);

        assertRefused(session, () -> session.abort(reason, MUCH_LATER));
    }

    /** The game may notice right away that it cannot work, before the hub noticed that it is ready. */
    @ParameterizedTest
    @EnumSource(
            value = SessionStatus.class,
            names = {"STARTING", "RUNNING"})
    void theGameAbortsWithATextForThePlayers(SessionStatus status) {
        var session = createSession(status);

        session.abortByGame("Not enough players joined", MUCH_LATER);

        assertThat(session.getStatus()).isEqualTo(SessionStatus.ABORTED);
        assertThat(session.getEndReason()).isEqualTo(EndReason.ABORTED_BY_GAME);
        assertThat(session.findResult()).contains(new GameResult.Aborted("Not enough players joined"));
    }

    @Test
    void aRunningSessionIsCompletedWithTheResult() {
        var session = createSession(SessionStatus.RUNNING);
        var results = createResults(session);

        session.complete(results, MUCH_LATER);

        assertThat(session.getStatus()).isEqualTo(SessionStatus.COMPLETED);
        assertThat(session.getEndReason()).isNull();
        assertThat(session.getEndedAt()).isEqualTo(MUCH_LATER);
        assertThat(session.findResult()).contains(new GameResult.Completed(results));
    }

    @ParameterizedTest
    @EnumSource(
            value = SessionStatus.class,
            names = {"RUNNING"},
            mode = Mode.EXCLUDE)
    void onlyARunningSessionIsCompleted(SessionStatus status) {
        var session = createSession(status);

        assertRefused(session, () -> session.complete(createResults(session), MUCH_LATER));
    }

    @Test
    void aResultNeedsExactlyTheParticipants() {
        var session = createSession(SessionStatus.RUNNING);
        var results = createResults(session);
        var incompleteResults = new HashMap<>(results);
        incompleteResults.remove(session.findPlayerId(JONAS).orElseThrow());
        var resultsWithStranger = new HashMap<>(results);
        resultsWithStranger.put("p_stranger", new PlayerResult(3, null, true, Set.of()));

        for (var wrongResults : List.of(incompleteResults, resultsWithStranger)) {
            assertRefused(session, () -> session.complete(wrongResults, MUCH_LATER));
        }
    }

    @ParameterizedTest
    @EnumSource(
            value = SessionStatus.class,
            names = {"COMPLETED", "FAILED", "ABORTED"})
    void nothingChangesAFinalState(SessionStatus status) {
        var session = createSession(status);

        for (var reason : Set.of(EndReason.CANCELLED_BY_HOST, EndReason.INSTANCE_CRASHED)) {
            assertRefused(session, () -> session.abort(reason, MUCH_LATER));
        }
        assertRefused(session, () -> session.abortByGame("Too late", MUCH_LATER));
    }

    @Test
    void onlyTheFirstEntryCounts() {
        var session = createSession(SessionStatus.RUNNING);
        var playerId = session.findPlayerId(JONAS).orElseThrow();

        session.recordEntry(playerId, LATER);
        session.recordEntry(playerId, MUCH_LATER);

        assertThat(session.getParticipants().get(playerId).getJoinedAt()).isEqualTo(LATER);
    }
}
