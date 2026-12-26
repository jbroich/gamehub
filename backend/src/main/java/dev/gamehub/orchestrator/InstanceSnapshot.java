package dev.gamehub.orchestrator;

/** How an instance is doing at the moment. */
public record InstanceSnapshot(SessionId sessionId, InstanceState state) {}
