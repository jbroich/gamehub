# ADR 037: Nobody Is Asked About a Forgotten Lobby

Status: Accepted · 2026-12-30

## Context

Whoever only closes the page stays a member of their lobby, for up to two hours, so that reloading or a short interruption changes nothing. Players do not know that. When they later joined a friend, the hub asked whether they want to leave another lobby, although in their eyes they were in none. Since a lobby opens with one click, this happens more often.

## Decision

- **Without a question:** creating or joining a lobby leaves the current one if no other member has it open and no game is running there. The player loses nothing that matters.
- **Otherwise the hub still asks** and answers `ALREADY_IN_LOBBY` as before. The page now names the game and the players in that lobby, so that nobody has to guess which one is meant.
- A lobby that the player got into only a moment ago is not forgotten either. Otherwise, a second click or another device would replace a new lobby right away.
- "Has it open" means the same as everywhere: short interruptions do not count, and after a restart of the hub everybody counts as there for a moment.

## Alternatives

- Leaving the lobby as soon as the page is closed: phones close connections all the time, and going to another page or into the game would do the same.
- Closing inactive lobbies earlier: it would also hit friends who are still waiting for somebody, and the question would only come less often.
- Never asking: one wrong click would leave friends or a running game.

## Consequences

- The invite link of a lobby stops working when its only member joins another one, now also without a question.
- Members who forgot the same lobby stay in it when one of them leaves. They will not be asked either, unless somebody comes back.
