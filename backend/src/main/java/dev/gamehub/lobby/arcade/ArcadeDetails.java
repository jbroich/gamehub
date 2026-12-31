package dev.gamehub.lobby.arcade;

import java.util.List;
import java.util.UUID;

/**
 * The arcade as one player sees it, who is in none of the lists.
 *
 * @param walkingSpeed in meters per second
 * @param visible whether others see this player, see {@code PUT /me/online-visibility}
 * @param elsewhere who is online, but not in the arcade
 */
public record ArcadeDetails(
        double walkingSpeed, boolean visible, List<ArcadeVisitor> visitors, List<OnlinePlayer> elsewhere) {

    /** Is at the first place right now and walks straight to the target. In meters from the entrance. */
    public record ArcadeVisitor(UUID userId, String displayName, double x, double z, double targetX, double targetZ) {}

    public record OnlinePlayer(UUID userId, String displayName) {}
}
