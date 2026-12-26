# ADR 015: Games Own Their Rules

Status: Accepted · 2026-12-26

## Context

Games differ in settings, teams, scoring and in how they treat players who leave. Whatever the hub knows about this becomes part of the Game Contract and is hard to change later.

## Decision

Settings and rules belong entirely to the game. The hub provides the participants and the host, and receives a placement per participant. Only the placement decides who won. The score is an optional whole number for display, and `finished: false` marks players who left early or never joined.

## Alternatives

- Settings in the lobby: the hub would need a form language for every kind of option.
- Teams in the result: not needed yet, and can be added to v1 as an optional field.
- Ranking by score: rules out games where lower is better.

## Consequences

Every game builds its own settings screen. The hub cannot show teams, and it cannot tell "everyone won" from "everyone lost" when a group plays against the game.
