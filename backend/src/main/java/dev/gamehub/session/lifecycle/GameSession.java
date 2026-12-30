package dev.gamehub.session.lifecycle;

import dev.gamehub.session.EndReason;
import dev.gamehub.session.SessionStatus;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * One play-through of a game and the only place that decides which state follows which, see ARCHITECTURE.md 5.1.
 *
 * <p>Whoever changes a session has to lock it first with {@link GameSessionRepository#findByIdForUpdate}. Otherwise, a
 * result and a cancellation that arrive together could both succeed.
 */
@Entity
@Table(schema = "session", name = "game_session")
public class GameSession {

    private static final Set<EndReason> REASONS_WHILE_STARTING = Set.of(
            EndReason.CAPACITY_EXHAUSTED,
            EndReason.IMAGE_UNAVAILABLE,
            EndReason.START_TIMEOUT,
            EndReason.INSTANCE_CRASHED);

    private static final Set<EndReason> REASONS_WHILE_RUNNING = Set.of(
            EndReason.INSTANCE_CRASHED,
            EndReason.HEARTBEAT_LOST,
            EndReason.MAX_DURATION_REACHED,
            EndReason.NOBODY_JOINED);

    private static final Set<EndReason> CANCELLATIONS =
            Set.of(EndReason.CANCELLED_BY_HOST, EndReason.CANCELLED_BY_ADMIN);

    @Id
    private UUID id;

    private UUID lobbyId;
    private UUID gameId;
    private UUID gameVersionId;

    private String addressName;

    @Enumerated(EnumType.STRING)
    private SessionStatus status;

    /** Null unless the session ended without a result. */
    @Enumerated(EnumType.STRING)
    private EndReason endReason;

    /** Text of the game for the players, null unless the game aborted the session. */
    private String abortReason;

    private Instant createdAt;

    /** When the instance was ready. */
    private Instant startedAt;

    private Instant lastHeartbeatAt;

    /** When the hub ends the session at the latest. */
    private Instant deadlineAt;

    private Instant endedAt;

    /** When the instance was gone for good. Separate from the status, so that cleaning up never changes a result. */
    private Instant resourcesReleasedAt;

    /** By their player ID, the only one the game knows. Only grows if the game lets players join late. */
    @ElementCollection
    @CollectionTable(schema = "session", name = "session_participant", joinColumns = @JoinColumn(name = "session_id"))
    @MapKeyColumn(name = "player_id")
    private Map<String, Participant> participants = new HashMap<>();

    protected GameSession() {}

    /** @param displayNamesByUserId everyone who takes part, including the host */
    GameSession(
            UUID lobbyId,
            UUID gameId,
            UUID gameVersionId,
            String addressName,
            UUID hostUserId,
            Map<UUID, String> displayNamesByUserId,
            Instant now,
            Instant deadline) {
        this.id = UUID.randomUUID();
        this.lobbyId = lobbyId;
        this.gameId = gameId;
        this.gameVersionId = gameVersionId;
        this.addressName = addressName;
        this.status = SessionStatus.STARTING;
        this.createdAt = now;
        this.deadlineAt = deadline;
        displayNamesByUserId.forEach((userId, displayName) ->
                participants.put(PlayerId.generate(), new Participant(userId, displayName, userId.equals(hostUserId))));
    }

    void markRunning(Instant now) {
        requireTransition(status == SessionStatus.STARTING, "start to run");
        status = SessionStatus.RUNNING;
        startedAt = now;
    }

    /** The instance never got ready. */
    void fail(EndReason reason, Instant now) {
        requireTransition(
                status == SessionStatus.STARTING && REASONS_WHILE_STARTING.contains(reason), "fail with " + reason);
        end(SessionStatus.FAILED, now);
        endReason = reason;
    }

    /** Cancelled, or something went wrong while the game was running. */
    void abort(EndReason reason, Instant now) {
        var isPossible = CANCELLATIONS.contains(reason)
                ? !isEnded()
                : status == SessionStatus.RUNNING && REASONS_WHILE_RUNNING.contains(reason);
        requireTransition(isPossible, "be aborted with " + reason);
        end(SessionStatus.ABORTED, now);
        endReason = reason;
    }

    /**
     * Also while the session is starting, because the game may notice that it cannot work before the hub notices that
     * it is ready.
     */
    void abortByGame(String reasonForPlayers, Instant now) {
        requireTransition(!isEnded(), "be aborted by the game");
        end(SessionStatus.ABORTED, now);
        endReason = EndReason.ABORTED_BY_GAME;
        abortReason = reasonForPlayers;
    }

    void complete(Map<String, PlayerResult> resultsByPlayerId, Instant now) {
        requireTransition(
                status == SessionStatus.RUNNING
                        && participants.keySet().containsAll(resultsByPlayerId.keySet())
                        && resultsByPlayerId.keySet().containsAll(findPlayerIdsThatNeedResult()),
                "be completed with this result");
        end(SessionStatus.COMPLETED, now);
        resultsByPlayerId.forEach(
                (playerId, result) -> participants.get(playerId).recordResult(result));
    }

    /** Everybody else may be missing in the result, see {@link Participant#needsResult}. */
    public Set<String> findPlayerIdsThatNeedResult() {
        return participants.entrySet().stream()
                .filter(participant -> participant.getValue().needsResult())
                .map(Map.Entry::getKey)
                .collect(Collectors.toSet());
    }

    /** The players are done. Their rounds are stored on their own, if the game has any. */
    void completeWithoutResult(Instant now) {
        requireTransition(status == SessionStatus.RUNNING, "be completed without a result");
        end(SessionStatus.COMPLETED, now);
    }

    private void end(SessionStatus finalStatus, Instant now) {
        status = finalStatus;
        endedAt = now;
    }

    /** Callers check first what they can. This is the last line of defence against a mistake in the hub itself. */
    private void requireTransition(boolean isPossible, String transition) {
        if (!isPossible) throw new IllegalStateException("A session that is " + status + " cannot " + transition);
    }

    void recordHeartbeat(Instant now) {
        lastHeartbeatAt = now;
    }

    /** The caller knows that the game allows it and that there is a free place. */
    void addLateParticipant(UUID userId, String displayName) {
        requireTransition(!isEnded(), "take in another player");
        participants.put(PlayerId.generate(), Participant.createLate(userId, displayName));
    }

    /** Remembers when a participant entered the game for the first time. */
    void recordEntry(String playerId, Instant now) {
        participants.get(playerId).recordEntry(now);
    }

    /** The participant stays in the result, but can no longer enter the game. */
    void revokeAccess(String playerId) {
        participants.get(playerId).revokeAccess();
    }

    /** The instance is gone. */
    public void markResourcesReleased(Instant now) {
        if (!isEnded()) throw new IllegalStateException("A session that is " + status + " still needs its instance");
        resourcesReleasedAt = now;
    }

    /** Whether at least one participant has opened the game. */
    public boolean wasEntered() {
        return participants.values().stream().anyMatch(participant -> participant.getJoinedAt() != null);
    }

    public boolean isEnded() {
        return status.isFinal();
    }

    /** Returns nothing if the user does not take part. */
    public Optional<String> findPlayerId(UUID userId) {
        return participants.entrySet().stream()
                .filter(participant -> userId.equals(participant.getValue().getUserId()))
                .map(Map.Entry::getKey)
                .findFirst();
    }

    /** What the game reported. Empty if the session is active or ended for another reason. */
    public Optional<GameResult> findResult() {
        if (endReason == EndReason.ABORTED_BY_GAME) return Optional.of(new GameResult.Aborted(abortReason));
        if (status != SessionStatus.COMPLETED) return Optional.empty();
        if (participants.values().stream().noneMatch(Participant::hasResult)) {
            return Optional.of(new GameResult.Ended());
        }
        return Optional.of(new GameResult.Completed(participants.entrySet().stream()
                .filter(participant -> participant.getValue().hasResult())
                .collect(Collectors.toMap(
                        Map.Entry::getKey, participant -> participant.getValue().getResult()))));
    }

    public UUID getId() {
        return id;
    }

    public UUID getLobbyId() {
        return lobbyId;
    }

    public UUID getGameId() {
        return gameId;
    }

    public UUID getGameVersionId() {
        return gameVersionId;
    }

    /**
     * The part of the public address that belongs to this session until its instance is gone, for example
     * {@code sample-game} or {@code sample-game--2}. Later sessions of the game use it again, see ADR 038.
     */
    public String getAddressName() {
        return addressName;
    }

    public SessionStatus getStatus() {
        return status;
    }

    /** Null unless the session ended without a result. */
    public EndReason getEndReason() {
        return endReason;
    }

    /** Untrusted text. Null unless the game aborted the session. */
    public String getAbortReason() {
        return abortReason;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    /** Null if the instance never got ready. */
    public Instant getStartedAt() {
        return startedAt;
    }

    /** Null before the first one. */
    public Instant getLastHeartbeatAt() {
        return lastHeartbeatAt;
    }

    public Instant getDeadlineAt() {
        return deadlineAt;
    }

    /** Null while the session is active. */
    public Instant getEndedAt() {
        return endedAt;
    }

    /** By their player ID. */
    public Map<String, Participant> getParticipants() {
        return Collections.unmodifiableMap(participants);
    }
}
