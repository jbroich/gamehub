# ADR 032: Several Rounds in One Session

Status: Accepted · 2026-12-29

## Context

A session ends with its result, and the instance is removed. For another round, everybody has to go back to the lobby of the hub, get ready again and wait for a new instance. For short games, that is annoying. Nobody develops a game for that: people meet to play for hours. They want to return to the waiting room of the game and start the next round there. A game can already do that and submit one result at the very end, but then a whole evening counts as a single session. A game without winners can only end as aborted, as if something had gone wrong.

## Decision

- **Staying in the game is the normal case**, and the guide for developers describes it as such. Whether a game reports results, after each round or once at the end, is up to the game.
- An optional addition to contract v1: **`PUT /rounds/{round}` stores the result of a round, and the session goes on.** A game that does not use it works exactly as before.
- **For the statistics, a round counts like a session**: points, wins, volts and achievements. Because statistics are calculated (ADR 025, ADR 026), only the query over the stored results had to change.
- Rounds are stored right away and **stay, however the session ends**. If the host ends the game or it crashes in the fifth round, four rounds count.
- A round only contains those who played it. So nobody loses points because they left earlier.
- The game numbers its rounds. The same round again changes nothing, so that a game can safely retry.
- The new outcome `ENDED` ends a session that has no result of its own, because its rounds are stored already or because the game has no results at all. A final `COMPLETED` counts as one more round.
- The lobby of the hub shows the last round, also while the game is running, and the host learns that the rounds so far count.

## Alternatives

- A button "Again" in the lobby of the hub: works for all games, but players still leave the game after every round, which is exactly what bothers them.
- One list of all rounds at the end: simpler, but a crash would cost the whole evening.
- Letting a session continue after its result: changes what existing games rely on, namely that the result ends it. That would be v2.

## Consequences

- One call more in the contract, but only for games that want it.
- An instance stays much longer and occupies one of the few places on the server. `maxSessionDurationMinutes` still limits that, at most four hours.
- The participants of a session are fixed. Whoever joins the lobby during a long evening has to wait until the others are done.
- The limit of 20 sessions per day that bring volts now applies to rounds as well.
- **Only a hub that knows this addition accepts rounds.** It has to be updated before the first game uses them.
