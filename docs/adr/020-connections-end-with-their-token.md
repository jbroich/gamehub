# ADR 020: Lobby Connections End With Their Token

Status: Accepted · 2026-12-26

## Context

The WebSocket of a lobby can stay open for hours. ADR 018 only checks requests, so an open connection would not notice that the account was disabled or that the player logged out.

## Decision

A connection lasts as long as the token from Keycloak that was valid when it was opened, one minute at most. Then the hub closes it with its own close code, and the page connects again right away. The new connection passes the same filters as every request. While Keycloak does not answer, a connection lasts 10 seconds.

## Alternatives

- The hub renews the token of every open connection itself: a second way to check logins, without a request and a response, which Spring Security needs for it.
- The page asks the hub regularly: a changed page could simply stop asking.

## Consequences

- One path checks every login.
- Each member reconnects about once a minute. Other members do not notice, because short interruptions do not count.
- The complete state is sent after every connection, so nothing gets lost in between.
