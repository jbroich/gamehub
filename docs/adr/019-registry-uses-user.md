# ADR 019: The Registry Module Uses the User Module

Status: Accepted · 2026-12-26

## Context

A game belongs to its developer. The module `registry` has to know who is calling, and it has to forget the developer when they delete their account. Until now, it was only allowed to use `platform`.

## Decision

`registry` may use `user`. It asks `UserDirectory` for the ID of the current user, and it listens to the event `AccountDeleted`. The event is published within the transaction that deletes the profile. Either all references disappear together with the profile, or none do.

## Alternatives

- Storing the ID from Keycloak as the owner: every module would depend on the login, and the reference would survive the deletion of the profile.
- Asynchronous events through the Event Publication Registry: needs another table and repeated attempts, although both modules share one database.

## Consequences

- `user` still knows nothing about games, so there is no cycle. `lobby` and `session` already use it in the same way.
- A listener that fails prevents the deletion of the account. That is intended, because otherwise personal references would remain.
- Every module that stores user IDs has to listen to this event.
