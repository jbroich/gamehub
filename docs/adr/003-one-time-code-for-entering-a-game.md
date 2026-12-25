# ADR 003: One-Time Code for Entering a Game

Status: Accepted · 2026-12-25

## Context

Players switch to a game without logging in again. Games must not gain access to the platform.

## Decision

The hub issues a one-time code that is valid for 60 seconds. It is placed in the URL fragment, and the game backend redeems it with the hub.

## Alternatives

Signed JWT: every game would have to check signature, expiry and reuse correctly on its own.

## Consequences

Joining requires the hub to be reachable. After that, the game manages its own player session.
