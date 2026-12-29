package dev.gamehub.session.lifecycle;

import java.util.Map;

/** What a game reports at the end. Two results are equal if they say the same, in whatever order. */
public sealed interface GameResult {

    /** @param resultsByPlayerId one for each participant */
    record Completed(Map<String, PlayerResult> resultsByPlayerId) implements GameResult {}

    /** All rounds were stored before, and the players have left. */
    record RoundsCompleted() implements GameResult {}

    /** @param reason text of the game for the players, without invisible characters */
    record Aborted(String reason) implements GameResult {}
}
