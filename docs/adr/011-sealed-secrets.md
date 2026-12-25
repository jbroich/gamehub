# ADR 011: Sealed Secrets in Git

Status: Accepted · 2026-12-25

## Context

Argo CD builds the platform from the repository, and plaintext secrets are forbidden there.

## Decision

Secrets are encrypted with Sealed Secrets and committed.

## Alternatives

Secrets created by hand: not reproducible. External secret service: additional infrastructure.

## Consequences

The controller's key must be backed up outside the VPS.
