# ADR 016: The Check Controls Docker, the Game Plays Itself

Status: Accepted · 2026-12-26

## Context

Game developers should find violations of the Game Contract before they submit a game, on their own machine and in the pipeline of their game. Whether an image runs as non-root cannot be seen over HTTP. The result can only be checked once a session has been played, and only the game knows its rules.

## Decision

- The mock hub starts the image itself through the Docker socket, with the restrictions of the cluster. Only the check gets this access, never the development mode.
- A script of the game plays the session through a fixed link per test player. `POST /finish` ends the check and returns the report.
- Whatever the script leaves out counts as not checked. This only fails in strict mode.
- When the result arrives, the check simulates a short outage.

## Alternatives

- The developer starts the container, and the mock hub only listens: no reliable statement about the user and the restrictions.
- Checking only what works without players: one-time codes and results would never be checked.
- Requiring a script that plays to the end: not reasonable for complex games.

## Consequences

- Access to the Docker socket amounts to full control over the machine. Developers should only check images they trust.
- The commands, the player links and `/finish` are used in the pipelines of the games, so they can only be extended.
- If the check is killed instead of stopped, its container and network stay behind. Both carry the label `gamehub.dev/check`.
