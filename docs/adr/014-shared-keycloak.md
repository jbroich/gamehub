# ADR 014: Shared Keycloak, Separate Databases

Status: Accepted · 2026-12-25

## Context

RAM is scarce on a VPS. Projects should still not interfere with each other.

## Decision

One Keycloak in the `keycloak` namespace with one realm per project. Each project runs its own PostgreSQL.

## Alternatives

Keycloak per project: too much RAM. Shared PostgreSQL: updates and restores affect all projects.

## Consequences

Updates or outages of Keycloak affect the login of all projects. User accounts belong to one realm, so there is no shared login across projects for now.
