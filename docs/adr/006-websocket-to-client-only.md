# ADR 006: Lobby WebSocket from Server to Client Only

Status: Accepted · 2026-12-25

## Context

The lobby needs a real-time view and reliable commands.

## Decision

Commands go through REST. The WebSocket sends the complete lobby state after every change.

## Alternatives

Commands over WebSocket: a second path for error handling and authorization.

## Consequences

After a lost connection, reconnecting is enough. Slightly more data is transferred.
