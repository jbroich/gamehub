package dev.gamehub.session.lifecycle;

import org.jspecify.annotations.Nullable;

/**
 * How one participant did, decided by the game.
 *
 * @param placement alone decides who won, 1 is the best. Several participants can share one.
 * @param score only shown to players
 * @param finished false if the participant left early or never joined
 */
public record PlayerResult(int placement, @Nullable Long score, boolean finished) {}
