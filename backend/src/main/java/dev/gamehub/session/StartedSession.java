package dev.gamehub.session;

import java.util.UUID;

/** An active session, as the host who started it learns about it. */
public record StartedSession(UUID id, SessionStatus status) {}
