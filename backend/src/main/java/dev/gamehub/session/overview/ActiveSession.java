package dev.gamehub.session.overview;

import dev.gamehub.session.SessionStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * A session that takes up a place on the server, as admins see it.
 *
 * @param status {@code STARTING} or {@code RUNNING}
 * @param playerNames everyone who was in the lobby at the start, without players who deleted their account
 */
record ActiveSession(
        UUID id,
        String gameSlug,
        String gameName,
        SessionStatus status,
        Instant createdAt,
        Instant deadlineAt,
        List<String> playerNames) {}
