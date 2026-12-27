package dev.gamehub.session.lifecycle;

import java.util.Set;
import org.jspecify.annotations.Nullable;

/**
 * How one participant did, decided by the game.
 *
 * @param placement alone decides who won, 1 is the best. Several participants can share one.
 * @param score only shown to players
 * @param finished false if the participant left early or never joined
 * @param achievements IDs, also those that are not in the manifest. Whoever reads them ignores these.
 */
public record PlayerResult(int placement, @Nullable Long score, boolean finished, Set<String> achievements) {}
