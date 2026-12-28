# ADR 030: Calls into a Lobby

Status: Accepted · 2026-12-28

## Context

Members of a lobby want to invite somebody who is on the hub anyway, without another app. The invitation should appear right away, on whatever page the other one is. In the code it is named **call**, because an invitation already is what leads to an account (ADR 022).

## Decision

- Every page of a player who is logged in keeps one more WebSocket open, `GET /ws/me`. It sends all current calls after every change, like the lobby does (ADR 006). Whoever has such a connection is online. Commands stay in REST.
- **Presence and calls are only in memory.** There is only one hub (ADR 007), a call is over after ten minutes, and after a restart everybody can call again.
- Every member can call, because every member can already pass on the invite code. A call also leads into a private lobby.
- **Whoever declines cannot be called into the same lobby again for ten minutes.** Otherwise, one person could make the hub unbearable for another.
- Members only see who could be called: nobody whom the host removed, and nobody who does not want to be seen online. A refusal never says which of these it is.
- Whoever is in a game is not online, because games open in the same tab. So nobody is disturbed while playing.

## Alternatives

- Asking the hub every few seconds: no second connection, but browsers slow down pages in the background to once a minute. An invitation would arrive too late just when it matters.
- Push notifications of the browser: also reach players without an open page, but need a permission, keys and a service of the browser vendors. Can follow later on top of this.
- Storing calls in the database: they would survive a restart, which hardly anybody would notice.

## Consequences

- One connection more per open page. They are cheap, and each one is checked every minute like the others (ADR 020).
- Everybody in a lobby sees who is online, unless they turned that off in their profile.
- With several hubs, presence and calls would have to be shared between them, like the presence in lobbies.
