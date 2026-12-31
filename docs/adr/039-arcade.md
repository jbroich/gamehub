# ADR 039: An Arcade to Walk Around In

Status: Accepted · 2026-12-31

## Context

Players buy robots in the workshop, and all of them exist as 3D models (work package 9.11). So far, only their owner sees them that way, on the start page. The project owner wants a virtual place where players walk around with them, meet, see who else is online and choose a game. The start page stays as it is, so both can be used.

## Decision

- **The arcade is one more page, `/arcade`, with everything the start page offers for getting into a game.** In the code and the interface it is not called a lobby, because that is the group before a game.
- **All games are on one large monitor, and the hall does not grow with the catalog.** In front of the monitor, a list with a search, the group size, favorites and a random choice finds one game out of hundreds, and the monitor shows it. The filter is the one of the start page. The hub needs no change for a new game.
- **Lobbies that anybody can join are portals at the sides**, with the game behind them. They are what changes all the time, so walking around is worth it. There are six. A lobby keeps its portal as long as it is open, and all lobbies are in a list as well.
- Whoever has the page open is a **visitor**. Everybody else who is online stands on a stage in the middle as a hologram, and is in a list next to it.
- **ADR 006 stays as it is.** `GET /ws/arcade` sends who is where after every change, and walking is a `PUT`. That works because players do not send where they are all the time, but only a start and a target when they walk somewhere else. Everybody walks straight and at the same speed, so the hub and all pages calculate the rest. Holding a key means walking to the wall, and releasing it means walking to where the player is.
- **Places are only in memory**, like who is online (ADR 007, ADR 030). A page sends its place again with every new connection.
- Whoever hides that they are online is not visible in the arcade either, and the page says so. They still see the others.
- **Jumps, waves, dances and laughs are gestures**, a `POST` each. The snapshots contain the latest one and how many there were, so that a page repeats every new one. How high a jump goes and what the face looks like is calculated by every page. The hub does not know heights, because nobody can stand on anything.
- The names come from the database only when somebody comes, goes or changes something, and not with every step.
- **Painted with WebGL and without a library.** The robots already exist as triangles in our own code. The arcade needs twelve small programs for the graphics card, for example for the sky, the shadows and the darkness in corners, while Three.js alone would almost double what browsers load for the hub (133 kB in addition to 145 kB, compressed). Robots in the arcade have a quarter of the corners, and consist of parts that move on their own: arms, head, eyes and mouth. The graphics are a file of their own that only the arcade loads.
- **Devices that are too slow get a simpler picture.** The page measures how long pictures take. If they take too long, it lowers the resolution first, then it also leaves out the darkness in corners and makes the shadows coarser.
- **It looks like a playground in the evening sky**, made of the same shiny plastic as the robots. The first version was full of neon light. The project owner found it too flashy, and light without shadows made everything look flat.
- Music only plays if there is a file for it, see `frontend/src/features/arcade/music/README.md`. A button turns it off, and the browser remembers that.
- The lists of games, lobbies and people work without 3D as well. They are the way for screen readers, and for browsers without WebGL.

## Alternatives

- Sending the place several times per second: every request reads and writes the login session in the database. Twenty players would cause a hundred of them per second.
- Walking over the WebSocket: cheaper than requests, but a second path for errors and permissions, which ADR 006 rejected.
- Three.js: less code of our own for the graphics, but a large new dependency of which the arcade would use little.
- A machine for every game: this was the first version. With hundreds of games, the way to one of them takes minutes, and nobody finds it.
- A room for every category or page of games: the hub knows no categories, and players would still have to look for the right room.
- Replacing the start page: slower on old devices, and searching is faster in a list.
- One arcade per lobby: nobody would meet anybody new there.

## Consequences

- The page decides where its player starts to walk, so somebody could appear anywhere in the arcade. That harms nobody.
- After an interruption, others may see a robot a little too late or walk a little faster until it is where it belongs.
- Players in a game are not in the arcade, because games open in the same tab.
- With more than six open lobbies, some are only in the list.
- With several hubs, the visitors would have to be shared between them, like everything else about who is online.
