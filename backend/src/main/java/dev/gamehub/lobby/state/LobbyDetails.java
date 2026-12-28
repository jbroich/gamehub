package dev.gamehub.lobby.state;

import dev.gamehub.session.Participation;
import dev.gamehub.session.SessionDetails;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * A lobby as one of its members sees it.
 *
 * @param revision grows with every change
 * @param members in the order they joined
 * @param session the one that is active, or the last one with its result. Null if there was none yet.
 */
public record LobbyDetails(
        UUID id,
        String inviteCode,
        LobbyVisibility visibility,
        LobbyStatus status,
        long revision,
        LobbyGame game,
        List<LobbyMember> members,
        @Nullable SessionDetails session) {

    /** The same lobby from the view of this member. */
    public LobbyDetails showTo(UUID viewerUserId) {
        var membersForViewer =
                members.stream().map(member -> member.showTo(viewerUserId)).toList();
        return new LobbyDetails(id, inviteCode, visibility, status, revision, game, membersForViewer, session);
    }

    /**
     * @param playable false if the game was disabled or has no approved version anymore, so that the host has to choose
     *     another one
     */
    public record LobbyGame(
            String slug, String name, int minPlayers, int maxPlayers, boolean hasImage, boolean playable) {}

    /**
     * @param ready always true for the host
     * @param you whether this is the player who asked
     * @param connected whether the player has the lobby open. Short interruptions do not count.
     * @param participation whether the player can enter the active session
     */
    public record LobbyMember(
            UUID userId,
            String displayName,
            boolean host,
            boolean ready,
            boolean you,
            boolean connected,
            Participation participation) {

        private LobbyMember showTo(UUID viewerUserId) {
            return new LobbyMember(
                    userId, displayName, host, ready, userId.equals(viewerUserId), connected, participation);
        }
    }
}
