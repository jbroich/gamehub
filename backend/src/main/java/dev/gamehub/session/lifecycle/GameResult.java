package dev.gamehub.session.lifecycle;

import java.util.Map;

/** What a game reports at the end. Two results are equal if they say the same, in whatever order. */
public sealed interface GameResult {

    /** @param resultsByPlayerId one for each participant, except for those who joined late and are not known to the game */
    record Completed(Map<String, PlayerResult> resultsByPlayerId) implements GameResult {}

    /** The players are done, and there is nothing to report besides the rounds that are already stored. */
    record Ended() implements GameResult {}

    /** @param reason text of the game for the players, without invisible characters */
    record Aborted(String reason) implements GameResult {}
}
