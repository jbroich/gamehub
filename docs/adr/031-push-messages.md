# ADR 031: Push Messages for Calls

Status: Accepted · 2026-12-28

## Context

A call (ADR 030) only reaches players who have a page of the hub open. The people one wants to play with are usually not at the computer, but have their phone with them.

## Decision

- **Web Push**: a player turns it on per browser in the profile. The browser gives the hub an address at its push service, and a small service worker shows the message. Tapping it leads right into the lobby.
- The message goes through a server of Google, Mozilla, Apple or Microsoft, whichever the browser belongs to. There is no other way. **The content is encrypted so that only the browser can read it** (RFC 8291). The service learns that this browser gets something from this hub, and when.
- **No new library**: Java has everything that is needed, elliptic curves, HMAC and AES-GCM. The combination is about a hundred lines and tested with the example of the RFC. The common library is old and brings along another crypto provider.
- **The hub creates its key itself** and keeps it in its database. So nobody has to set up a secret. It only allows sending messages to browsers whose address one knows as well.
- **The hub only calls push services from a list.** The address comes from the browser of a player, who could otherwise make the hub call anything, also inside of the cluster.
- Players in a running game get no messages. Whoever declines has peace from the same caller for ten minutes, also in other lobbies, because a phone that rings is more annoying than a hint on a page.
- Logging out ends the messages in this browser. If somebody else logs in there, it belongs to them.
- The service worker caches nothing. The hub is of no use offline, and an old version in a cache would only cause trouble.

## Alternatives

- An app in the stores of Google and Apple: much more work, accounts and fees for the same message.
- Messages through Discord or by email: need another account, and the hub stores no email addresses (ADR 022).

## Consequences

- On iPhone and iPad, it only works after the player put the hub on the home screen. The profile explains how.
- If the database is lost without a backup, everybody has to turn it on again.
- The addresses of browsers are personal data. They are deleted with the account, when a player logs out or turns it off, and when the push service says that they are gone.
- Whether a message really arrives, the hub never learns.
