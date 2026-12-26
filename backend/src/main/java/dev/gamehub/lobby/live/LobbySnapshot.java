package dev.gamehub.lobby.live;

import dev.gamehub.lobby.state.LobbyDetails;
import java.util.Set;
import java.util.UUID;

/**
 * A lobby at one moment, for everyone who has it open.
 *
 * @param details null if the lobby is closed
 * @param removedUserIds players whom the host removed
 * @param mayLoseSomeoneSoon whether a member is not connected, but still has a moment to come back
 */
record LobbySnapshot(LobbyDetails details, Set<UUID> removedUserIds, boolean mayLoseSomeoneSoon) {

    boolean isClosed() {
        return details == null;
    }

    boolean hasMember(UUID userId) {
        return !isClosed()
                && details.members().stream().anyMatch(member -> member.userId().equals(userId));
    }
}
