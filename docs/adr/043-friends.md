# ADR 043: Friends Who Both Agreed

Status: Accepted · 2026-12-31 · Supersedes the part of ADR 029 that rejected a friends list

## Context

ADR 029 rejected a friends list, because everybody here knew somebody already. By now there are more players, and the list of everybody who is online says little about the people one actually plays with. The project owner wants a list of friends that shows who of them is online. `ARCHITECTURE.md` already planned friendships for the module `user`.

## Decision

- **Two players are friends once one has asked and the other one has agreed.** If both ask, they are friends right away, also at the same moment. The database stores one row for both players and allows only one per pair.
- **Whoever declines does not have to explain it.** The other one keeps seeing that nobody has answered, and asking again changes nothing. The one who declined can still ask later.
- **Players are found by their whole name**, or added from their card in the lobby and the arcade. Names are not unique, so there can be several results, each with its picture. Parts of a name find nobody, so that nobody can look through all accounts.
- **Friends see three states: online, playing and offline.** Whoever has a page open is online (ADR 030). Games open in the same tab, so members of a lobby in a game count as playing. There is no "last seen".
- **Whoever hides that they are online looks offline to their friends as well.** One setting for everything is easier to trust than two.
- Who is online otherwise stays visible as before, in the lobby and the arcade. Friends come first there or are marked.
- **The module `user` stores friendships, the module `lobby` knows who is online** and puts both together. That needs no new dependency.
- The connection that every page has already, `/ws/me`, also sends the friends and requests. The hub remembers what it last told about everybody and only sends something when it changed, because every page connects again each minute.

## Alternatives

- Following without asking: simpler, but somebody could watch when others come and go without them knowing.
- Requests by email or as a message on the device: there are no addresses (ADR 017), and a request can wait until the next visit.
- Asking the hub every few seconds: the list would always be a little late, and the number in the header would cost a request per page.
- A state "last seen": tells more about people than anybody needs to play together.

## Consequences

- `GET /me/calls` is now `GET /me/news`, because it always sends the same as `/ws/me`. Only tests used it.
- Whoever was declined can take the request back and then ask once more. In a circle of invited people, that is acceptable. Blocking somebody would be a feature of its own.
- With several hubs, the last told states would have to be shared like the presence itself.
