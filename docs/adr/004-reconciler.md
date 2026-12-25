# ADR 004: Desired State in PostgreSQL with a Reconciler

Status: Accepted · 2026-12-25

## Context

The hub can crash between the database commit and the Kubernetes call.

## Decision

The desired state is stored in PostgreSQL. A reconciler brings the instances in line regularly and idempotently.

## Alternatives

Direct call within the request: orphaned or missing instances after a crash.

## Consequences

Starting is asynchronous. Resource names are derived from the session ID.
