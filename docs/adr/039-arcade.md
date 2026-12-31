# ADR 039: An Arcade to Walk Around In

Status: Accepted · 2026-12-31

## Context

Players buy robots in the workshop, and all of them exist as 3D models (work package 9.11). So far, only their owner sees them that way, on the start page. The project owner wants a virtual place where players walk around with them, meet, see who else is online and choose a game. The start page stays as it is, so both can be used.

## Decision

- **The arcade is one more page, `/arcade`, with everything the start page offers for getting into a game.** Every game of the catalog gets a machine, in the order of the catalog. The hub needs no change for a new game. In the code and the interface it is not called a lobby, because that is the group before a game.
- Whoever has the page open is a **visitor**. Everybody else who is online stands on a stage in the middle as a hologram, and is in a list next to it.
- **ADR 006 stays as it is.** `GET /ws/arcade` sends who is where after every change, and walking is a `PUT`. That works because players do not send where they are all the time, but only a start and a target when they walk somewhere else. Everybody walks straight and at the same speed, so the hub and all pages calculate the rest. Holding a key means walking to the wall, and releasing it means walking to where the player is.
- **Places are only in memory**, like who is online (ADR 007, ADR 030). A page sends its place again with every new connection.
- Whoever hides that they are online is not visible in the arcade either, and the page says so. They still see the others.
- The names come from the database only when somebody comes, goes or changes something, and not with every step.
- **Painted with WebGL and without a library.** The robots already exist as triangles in our own code. The arcade needs four small programs for the graphics card, while Three.js alone would almost double what browsers load for the hub (133 kB in addition to 152 kB, compressed). Robots in the arcade have a quarter of the corners.
- The lists of games and people work without 3D as well. They are the way for screen readers, and for browsers without WebGL.

## Alternatives

- Sending the place several times per second: every request reads and writes the login session in the database. Twenty players would cause a hundred of them per second.
- Walking over the WebSocket: cheaper than requests, but a second path for errors and permissions, which ADR 006 rejected.
- Three.js: less code of our own for the graphics, but a large new dependency of which the arcade would use little.
- Replacing the start page: slower on old devices, and searching is faster in a list.
- One arcade per lobby: nobody would meet anybody new there.

## Consequences

- The page decides where its player starts to walk, so somebody could appear anywhere in the arcade. That harms nobody.
- After an interruption, others may see a robot a little too late or walk a little faster until it is where it belongs.
- Players in a game are not in the arcade, because games open in the same tab.
- With several hubs, the visitors would have to be shared between them, like everything else about who is online.
