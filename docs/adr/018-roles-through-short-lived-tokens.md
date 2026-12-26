# ADR 018: Roles Through Short-Lived Tokens

Status: Accepted · 2026-12-26

## Context

A login lasts for 7 days without use. If an admin revokes a role or disables an account in Keycloak, this must take effect right away, and not only at the next login.

## Decision

Tokens from Keycloak are valid for one minute. If a request arrives after that, the hub gets a new one, which contains the current roles. If Keycloak refuses because the account was disabled, deleted or logged out, the hub ends the login. If Keycloak does not answer, the last known roles stay valid until it does.

## Alternatives

- Asking Keycloak for every request: immediate, but slow, and the hub would depend on Keycloak all the time.
- A scheduler that checks all logins: work for players who are not doing anything, and no faster for the others.
- Keycloak notifies the hub: only possible for ended logins, not for changed roles.

## Consequences

- Changes take effect after one minute at most.
- Logins in Keycloak have to last longer than in the hub, so its realm allows 8 days without use.
- While Keycloak is down, a revoked role still works. In an emergency, delete the rows in `platform.spring_session`.
- Open connections, such as the WebSocket of the lobby, do not send requests and need a check of their own.
