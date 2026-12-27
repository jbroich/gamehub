# ADR 025: Leaderboards from Stored Results

Status: Accepted · 2026-12-27

## Context

Players want to see who does best, over all games and for each of them. Games have reported placements since the beginning, with two to eight players in a session, and sometimes teams. The number of sessions is small: a group of friends plays a few thousand in a year.

## Decision

- **Points:** for each opponent they beat in a session, players get a point. Equal placements beat nobody. Wins are shown next to it, but only decide between players with the same points.
- Only finished sessions with at least two players count. Whoever was in the lobby but never entered the game is not counted, neither as a player nor as beaten.
- The new module `statistics` calculates the leaderboards from the results in `session` whenever somebody opens them. It stores no copy, so all sessions from before count as well, and a deleted account disappears on its own.
- Only players who are logged in see leaderboards. Everybody can hide themselves in the profile. Then nobody sees them there, but the points of others against them stay.
- A month begins at midnight in the time zone of the players, which is configuration.

## Alternatives

- Counting wins only: simple, but a win against one opponent would be worth as much as one against seven, and a second place nothing.
- Sorting by the share of wins: whoever plays once and wins is at the top.
- A table of points that each finished session adds to: faster with very many sessions, but it needs the old sessions afterwards, and can differ from the results.
- Nobody is visible until they agree: the leaderboards would stay empty for a long time.

## Consequences

- Games need no change, and a new game takes part right away.
- A game that reports wrong placements distorts the leaderboards. Developers are trusted.
- With very many sessions, opening a leaderboard gets slow. Then the results have to be added up beforehand.
