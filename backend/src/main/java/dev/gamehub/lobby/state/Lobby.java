package dev.gamehub.lobby.state;

import dev.gamehub.platform.ProblemException;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;

/**
 * A group of players and the rules for it. Whoever changes a lobby has to lock it first, see {@link LobbyLocks}.
 * Otherwise, two players could take the last free slot at the same time.
 */
@Entity
@EntityListeners(LobbyChangePublisher.class)
@Table(schema = "lobby", name = "lobby")
public class Lobby {

    @Id
    private UUID id;

    private UUID gameId;

    /** One of the members, or null once the lobby is closed. */
    private UUID hostUserId;

    private String inviteCode;

    @Enumerated(EnumType.STRING)
    private LobbyVisibility visibility;

    @Enumerated(EnumType.STRING)
    private LobbyStatus status;

    /** Grows with every change, so that a browser recognizes which of two states is newer. */
    private long revision;

    private Instant createdAt;
    private Instant lastActivityAt;

    /**
     * The members by their user ID. Hibernate reads and writes them together with the lobby, because they do not exist
     * without it.
     */
    @ElementCollection
    @CollectionTable(schema = "lobby", name = "lobby_member", joinColumns = @JoinColumn(name = "lobby_id"))
    @MapKeyColumn(name = "user_id")
    private Map<UUID, Membership> members = new HashMap<>();

    @ElementCollection
    @CollectionTable(schema = "lobby", name = "removed_player", joinColumns = @JoinColumn(name = "lobby_id"))
    @Column(name = "user_id")
    private Set<UUID> removedUserIds = new HashSet<>();

    protected Lobby() {}

    public Lobby(UUID hostUserId, UUID gameId, InviteCode inviteCode, Instant now) {
        this.id = UUID.randomUUID();
        this.gameId = gameId;
        this.hostUserId = hostUserId;
        this.inviteCode = inviteCode.value();
        this.visibility = LobbyVisibility.PUBLIC;
        this.status = LobbyStatus.OPEN;
        this.createdAt = now;
        this.members.put(hostUserId, new Membership(false, now));
        recordChange(now);
    }

    public void join(UUID userId, int maxPlayers, Instant now) {
        requireRoomFor(userId, maxPlayers);
        members.put(userId, new Membership(false, now));
        recordChange(now);
    }

    /** Refuses if the player was removed or if there is no free slot. */
    public void requireRoomFor(UUID userId, int maxPlayers) {
        if (removedUserIds.contains(userId)) {
            throw new ProblemException(
                    HttpStatus.FORBIDDEN, "REMOVED_FROM_LOBBY", "The host removed you from this lobby");
        }
        if (members.size() >= maxPlayers) {
            throw new ProblemException(HttpStatus.CONFLICT, "LOBBY_FULL", "This lobby is full");
        }
    }

    /** If the host leaves, the longest-standing member takes over. If nobody is left, the lobby is closed. */
    public void leave(UUID userId, Instant now) {
        members.remove(userId);
        if (members.isEmpty()) {
            close(now);
            return;
        }
        if (isHost(userId)) hostUserId = getUserIdsByJoining().getFirst();
        recordChange(now);
    }

    public void changeReady(UUID userId, boolean ready, Instant now) {
        members.computeIfPresent(userId, (memberUserId, membership) -> membership.withReady(ready));
        recordChange(now);
    }

    /** The removed player can never join this lobby again. */
    public void removeMember(UUID userId, Instant now) {
        requireMember(userId);
        removedUserIds.add(userId);
        leave(userId, now);
    }

    public void handOverHost(UUID newHostUserId, Instant now) {
        requireMember(newHostUserId);
        hostUserId = newHostUserId;
        recordChange(now);
    }

    /** Whoever is in the lobby stays there. */
    public void changeVisibility(LobbyVisibility newVisibility, Instant now) {
        visibility = newVisibility;
        recordChange(now);
    }

    /** Everyone has to confirm the new game, so nobody is ready anymore. */
    public void changeGame(UUID newGameId, int maxPlayers, Instant now) {
        if (status == LobbyStatus.IN_GAME) {
            throw new ProblemException(HttpStatus.CONFLICT, "LOBBY_IN_GAME", "Not possible while a game is running");
        }
        if (members.size() > maxPlayers) {
            throw new ProblemException(
                    HttpStatus.CONFLICT, "TOO_MANY_PLAYERS", "This lobby has more players than the game allows");
        }
        gameId = newGameId;
        members.replaceAll((userId, membership) -> membership.withReady(false));
        recordChange(now);
    }

    /** Only if everyone is ready and the number of players fits. */
    public void startGame(int minPlayers, int maxPlayers, Instant now) {
        if (members.size() < minPlayers) {
            throw new ProblemException(
                    HttpStatus.CONFLICT, "TOO_FEW_PLAYERS", "This game needs at least " + minPlayers + " players");
        }
        if (members.size() > maxPlayers) {
            throw new ProblemException(
                    HttpStatus.CONFLICT, "TOO_MANY_PLAYERS", "This lobby has more players than the game allows");
        }
        var missingPlayers =
                members.keySet().stream().filter(userId -> !isReady(userId)).count();
        if (missingPlayers > 0) {
            throw LobbyProblems.createLobbyNotReady(
                    missingPlayers + " of " + members.size() + " players are not ready.");
        }
        status = LobbyStatus.IN_GAME;
        recordChange(now);
    }

    /** The members can enter the game now, or finished a round. What the lobby shows about the session has changed. */
    public void recordGameProgress(Instant now) {
        if (status == LobbyStatus.IN_GAME) recordChange(now);
    }

    /** Everyone has to confirm the next game, so nobody is ready anymore. A closed lobby stays closed. */
    public void endGame(Instant now) {
        if (status != LobbyStatus.IN_GAME) return;
        status = LobbyStatus.OPEN;
        members.replaceAll((userId, membership) -> membership.withReady(false));
        recordChange(now);
    }

    /** Also forgets everyone who was here. Only the lobby itself stays, because sessions refer to it. */
    public void close(Instant now) {
        status = LobbyStatus.CLOSED;
        hostUserId = null;
        members.clear();
        removedUserIds.clear();
        recordChange(now);
    }

    private void recordChange(Instant now) {
        revision++;
        lastActivityAt = now;
    }

    private void requireMember(UUID userId) {
        if (!hasMember(userId)) throw LobbyProblems.createMemberNotFound();
    }

    public boolean hasMember(UUID userId) {
        return members.containsKey(userId);
    }

    public boolean isHost(UUID userId) {
        return userId.equals(hostUserId);
    }

    /** The host always counts as ready, because they decide when the game starts. */
    public boolean isReady(UUID userId) {
        return isHost(userId) || members.get(userId).ready();
    }

    public boolean isPublic() {
        return visibility == LobbyVisibility.PUBLIC;
    }

    public boolean isInGame() {
        return status == LobbyStatus.IN_GAME;
    }

    public boolean isClosed() {
        return status == LobbyStatus.CLOSED;
    }

    /** Never while a game is running, because that may take longer without anyone changing the lobby. */
    public boolean isInactiveSince(Instant latestActivity) {
        return status == LobbyStatus.OPEN && !lastActivityAt.isAfter(latestActivity);
    }

    /** The members, the longest-standing one first. */
    public List<UUID> getUserIdsByJoining() {
        return members.entrySet().stream()
                .sorted(Comparator.comparing(member -> member.getValue().joinedAt()))
                .map(Map.Entry::getKey)
                .toList();
    }

    /** Players whom the host removed. */
    public Set<UUID> getRemovedUserIds() {
        return Set.copyOf(removedUserIds);
    }

    public Instant getJoinedAt(UUID userId) {
        return members.get(userId).joinedAt();
    }

    public UUID getId() {
        return id;
    }

    public UUID getGameId() {
        return gameId;
    }

    public String getInviteCode() {
        return inviteCode;
    }

    public LobbyVisibility getVisibility() {
        return visibility;
    }

    public LobbyStatus getStatus() {
        return status;
    }

    public long getRevision() {
        return revision;
    }
}
