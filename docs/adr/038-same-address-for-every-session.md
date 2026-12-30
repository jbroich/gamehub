# ADR 038: The Same Address for Every Session

Status: Accepted · 2026-12-30

## Context

Every session had an address of its own that contained its ID. Browsers remember for each address whether a page may use the microphone, and they store what a game wants to keep there. So players were asked for the microphone in every single session, and every session started with the default settings of the game.

## Decision

- **The address contains the ID of the game instead of the session:** `<game>.play.example.com`. Every later session of the game has the same one.
- Sessions of the same game that exist at the same time get a number: `<game>--2`, `<game>--3` and so on. A new session takes the lowest free one, because players most likely know it already. IDs of games never contain two hyphens in a row, so no game can get the address of another one.
- **An address stays taken until the instance is gone,** not only until the session has ended. A unique index makes sure of that. Sessions of the same game that start together choose one after the other.
- The hub stores the name with the session. Sessions from before this change keep their old one.
- Pods, services and everything else of an instance are still named after the session. Only the address changes.

## Alternatives

- Showing games in a frame of one common page: browsers would ask only once for all games. But every game would have to allow it, and each of them could use the microphone without the player ever having agreed to that game.
- One address for all games that take turns with it: they would find the stored data, cookies and service workers of each other.
- A path instead of a subdomain: all games would share one origin, with the same problem and no protection from each other.

## Consequences

- Browsers ask **once per game**, and once more for each number. That can also happen if a lobby starts a game again right after its end, because the earlier instance stays for another minute.
- It only helps if players allow the microphone permanently. Some browsers offer to allow it only this time or ask again on their own.
- What a game stores in the browser is still there in the next session. Its page may also still be in the cache, so a game has to tell browsers to check for a new version of it.
- The cookie of an earlier session still arrives. Games already refuse it, because its random value means nothing to a new instance.
- Addresses can be guessed. That changes nothing, because nobody gets into a game without a one-time code.
