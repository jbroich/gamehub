# ADR 035: Joining a Running Game

Status: Accepted · 2026-12-30

## Context

The participants of a session were fixed at its start. Since players stay in a game for a whole evening (ADR 032), whoever comes into the lobby half an hour later had to wait until everybody else was done. Some games could easily take them in, for example with the next round. For others, such as a card game with dealt cards, it makes no sense. Games that are already published rely on `players` never changing.

## Decision

- An optional addition to contract v1: **`lateJoin` in the manifest says that a game takes in players later.** Without it, nothing changes.
- Members of the lobby who do not take part yet get a button in it. They become participants with `POST /lobbies/{id}/join-game` and then enter with a one-time code like everybody else.
- **The game learns about them when they redeem their code**, whose answer always contained ID and name. `GET /session` lists them from then on. There is no message from the hub to the game.
- **They may be missing in a `COMPLETED` result.** Somebody may enter in the moment in which the game submits it. A refused result would cost everybody else theirs.
- A session never has more participants than `maxPlayers` of its version. Whoever left still counts, because they stay in the result. The lock on the session makes sure of that, also if two players want the last place.
- The game decides whether late players watch until the next round or play at once.

## Alternatives

- Letting everybody into every game: existing games refuse unknown players, who would end up in front of an error.
- Taking in everybody who joins the lobby: whoever only looks into it would take up a place in the game.
- A message to the game as soon as somebody joins: a new kind of connection in the other direction, only to learn the same a few seconds earlier.
- Refusing results without late players: correct on paper, but a race between a player who enters and a game that ends.

## Consequences

- Every game has to be adapted and submitted with a new manifest before anybody notices anything.
- **Only a hub that knows this addition accepts such a manifest.** It has to be updated first.
- A late player who is missing in the result gets no points for it.
