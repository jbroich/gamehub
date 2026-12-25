# ADR 005: Single Pod Without Restart per Session

Status: Accepted · 2026-12-25

## Context

The game state only lives in the memory of the instance.

## Decision

One Pod per session with `restartPolicy: Never` and `activeDeadlineSeconds`.

## Alternatives

Deployment or Job: a restart would create an empty session.

## Consequences

A crash ends the session as `ABORTED`. Recovery is not part of the MVP.
