# ADR 027: Shop with Purchases as the Only Stored Part

Status: Accepted · 2026-12-27

## Context

Players want to spend their volts (ADR 026) on pictures, frames, colors for their name and titles. Others should see them in the lobby, after a session and in the leaderboards. Nobody may spend the same volts twice, not even with two tabs at the same moment.

## Decision

- The shop is part of the module `statistics`, because what somebody can spend follows from their sessions. The balance is what they earned minus what they paid. **Only purchases with their price and what somebody wears are stored.**
- Both belong to one row per player, the wardrobe. A purchase locks it first, so purchases of the same player happen one after the other. The database also refuses the same item twice.
- Some items cannot be bought and come with an achievement. They are not stored either.
- The hub knows the items, their kind and price. Pictures, colors and texts are part of the frontend.
- **The lobby and the sessions know nothing about looks.** The frontend asks for the looks of the players it already shows. So these modules need no new dependency, and games never learn about looks. The leaderboards contain the looks themselves, because they must not contain IDs.
- Everything is decoration and costs volts, never real money. There are no uploads, because somebody would have to check them.

## Alternatives

- A module of its own: it would need almost everything from `statistics` and hardly add a boundary.
- Looks as part of the profile in the module `user`: that module would have to ask `statistics` who owns what, which would be a cycle.
- Sending looks with every change of a lobby: `lobby` would depend on `statistics`, only for decoration.

## Consequences

- **The names of items are stored, so an item must never be renamed or removed.** A new price only applies to new purchases.
- Whoever changes their look while others are in the same lobby is seen with it after the others open the lobby again or somebody joins or leaves.
- If the hub cannot answer for looks, everybody looks plain and everything else keeps working.
