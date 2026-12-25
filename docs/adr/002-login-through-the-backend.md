# ADR 002: Hub Backend Holds the Keycloak Tokens

Status: Accepted · 2026-12-25

## Context

The browser must not store tokens that an XSS bug could read.

## Decision

The backend performs the OIDC login. The browser only receives a session cookie with the `__Host-` prefix.

## Alternatives

Tokens in the browser: readable through XSS, complex to refresh.

## Consequences

Sessions are stored in PostgreSQL. CSRF protection is required, and the token lives in the server session.
