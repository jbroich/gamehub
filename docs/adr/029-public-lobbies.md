# ADR 029: Lobbies Are Public Unless the Host Decides Otherwise

Status: Accepted · 2026-12-28

## Context

To play together, somebody has to send an invite link through another app every time. Players want to see in the hub who is waiting right now. The project owner thought of a friends list for that.

## Decision

- Everybody with an account sees public lobbies on the start page and joins with one click. **No friends list**: accounts only exist by invitation (ADR 022), so everybody here knows somebody. A list would first need requests from everybody to everybody.
- **New lobbies are public.** Otherwise, hardly anybody would find the option, and the start page would stay empty. The host can make a lobby private at any time, and all members see which of the two it is. Lobbies from before stay private.
- The list does not contain the invite code. It would still work after the lobby became private.
- Only lobbies in which somebody is connected are shown, or whose members are in a game. Players whom the host removed do not see the lobby.
- The page asks for the list every ten seconds while somebody looks at it.

## Alternatives

- Private by default: safer, but then the feature would hardly be used in a group of friends.
- Pushing the list through a WebSocket: faster, but it would need a second kind of connection that nobody misses at ten seconds.
- A friends list: makes sense once many people have an account who do not know each other.

## Consequences

- Everybody with an account learns who is playing what with whom, unless the lobby is private.
- The more people have an account, the less this default fits. Then it has to be decided again.
