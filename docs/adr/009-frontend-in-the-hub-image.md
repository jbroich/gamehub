# ADR 009: Frontend and Backend in One Image

Status: Accepted · 2026-12-25

## Context

The session cookie and origin check require the same origin.

## Decision

The Spring Boot backend serves the built frontend.

## Alternatives

Separate web server: a second deployment with no benefit.

## Consequences

Frontend and backend are always on the same version. Locally, Vite forwards API calls.
