# ADR 007: One Hub Replica in the MVP

Status: Accepted · 2026-12-25

## Context

Multiple replicas would have to exchange WebSocket messages with each other. The target is a single VPS.

## Decision

One replica with the `Recreate` deployment strategy.

## Alternatives

Multiple replicas with a message broker: additional infrastructure without failover on a single server.

## Consequences

Short interruption during rollout. Running sessions are not affected.
