# ADR 042: A Sky of Its Own, Less Shine and the Whole Floor

Status: Accepted · 2026-12-31 · Supersedes the parts of ADR 041 about the clouds and the shine

## Context

The project owner tried the city of ADR 041. The clouds, the background and the shine were too close to another project of theirs, and more than they wanted. They like the robots and the floating islands. They also disliked that players could only walk in a rectangle in the middle, and want to use all of the hall.

## Decision

- **The sky is calm and has the colors of the hub**: violet, a warm horizon, a few pale planets and mist below. It is one small program for the graphics card. The relief of clouds, the pictures of clouds and their image file are gone.
- **Only robots shine.** Buildings, plates and the floor are matte, so that the robots stand out.
- **The floating islands are higher and in view** for whoever enters.
- **Players can walk everywhere up to the railing**, also behind the gates and the monitor. Only things that stand there are in the way. They are described as lines with a radius in `obstacles.ts`, next to the places of the decoration, so that both always fit together.
- **Whoever points somewhere takes the shortest way around everything.** The page looks for it and tells the hub about each straight part when it begins. With keys, robots walk past what is in front of them, but stop at gates and at the railing.
- **The camera comes closer** when a wall would be between it and the player.

The hub still only knows straight walks and does not check obstacles. Nobody gains anything by walking through a tree, so it does not need to know what the hall looks like. The API does not change.

## Alternatives

- Fewer clouds of the same kind: still the look of the other project.
- A grid for finding ways: simpler, but the ways have corners, and each corner is a message to the hub.
- Obstacles in the hub: every change of the decoration would need a change in the backend.

## Consequences

- New decoration on the floor needs an entry in `obstacles.ts`, or players walk through it.
- Others see a walk with keys around something as several short straight lines, which can cut a corner a little.
