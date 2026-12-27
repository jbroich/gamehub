# ADR 028: Achievements of Games

Status: Accepted · 2026-12-27

## Context

Developers want to reward what only their game knows about, for example answering every question correctly. The project owner wants this only if it hardly affects the games: no additional call, nothing to remember, and no change to games that do not need it.

## Decision

- An optional addition to contract v1: the manifest may list up to 10 `achievements` with `id`, `name` and `description`, and a result may name the `achievements` of each player.
- A game reports what happened in this session. **The hub counts each achievement once**, so a game does not have to know what players have already.
- **IDs that are not in the manifest are ignored**, and the result still counts. A typo must not cost players a whole evening, and with automatic updates (ADR 023) an image may be ahead of its manifest. The mock hub reports such IDs, so developers notice them.
- The result is stored as the game sent it. What counts is calculated, like everything in the statistics (ADR 026): an achievement counts if any version that was ever approved has it.
- **Every achievement brings 50 volts, at most 10 per player and game.** Otherwise, developers would decide about the prices in the shop (ADR 027), or new IDs in every version would be an endless source.
- Admins see all achievements before they approve a version, because their texts are shown to players.

## Alternatives

- A call of its own while the game is running: faster feedback, but one more thing that can fail, and what belongs to an aborted session would be unclear.
- Refusing a result with an unknown ID, like every other mistake: developers would notice right away, but at the expense of players.
- Volts chosen by the developer: easy to abuse.

## Consequences

- Games without achievements need no change, and neither does `contractVersion`.
- Players see achievements after the session and not during it. A game can show its own hint in the meantime.
- Nobody loses an achievement that a later version removes. It is only no longer offered to others.
- Name and description exist in one language, like the name of the game.
- **Only a hub that knows this addition accepts such a manifest or result.** The hub has to be updated before the first game uses it.
