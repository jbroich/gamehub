package dev.gamehub.lobby.state;

import java.util.List;
import java.util.UUID;

/**
 * A lobby as one of its members sees it.
 *
 * @param revision grows with every change
 * @param members in the order they joined
 */
public record LobbyDetails(
        UUID id, String inviteCode, LobbyStatus status, long revision, LobbyGame game, List<LobbyMember> members) {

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
     */
    public record LobbyMember(
            UUID userId, String displayName, boolean host, boolean ready, boolean you, boolean connected) {}
}
