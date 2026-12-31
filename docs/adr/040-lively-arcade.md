# ADR 040: Lively Robots and a Playground Instead of Neon Light

Status: Accepted · 2026-12-31 · Supersedes the parts of ADR 039 about how the arcade looks

## Context

The project owner tried the arcade of ADR 039. The neon light, the beams and the skyline were too flashy, everything looked flat, and the robots were slow and lifeless. They should be fast and funny, jump, move their arms and change their faces. There should be music as well.

## Decision

- **Jumps, waves, dances and laughs are gestures**, a `POST` each. The snapshots contain the latest one and how many there were, so that a page repeats every new one. How high a jump goes and what the face looks like is calculated by every page. The hub does not know heights, because nobody can stand on anything.
- **The arcade looks like a playground in the evening sky**, made of the same shiny plastic as the robots. Real shadows and darkness in corners replace the beams, the skyline and the reflection in the floor. Without shadows, everything looked flat.
- **It is still painted with WebGL and without a library**, now with twelve small programs for the graphics card.
- **Robots in the arcade consist of parts that move on their own**: body, arms, head, eyes and mouth. The still pictures join the same parts.
- **Devices that are too slow get a simpler picture.** The page lowers the resolution first, then it leaves out the darkness in corners and makes the shadows coarser. The simplest step has half the resolution and is for devices without a graphics card. They need it most: while a page paints for a second, it cannot connect again in time, and the hub then thinks that its player has left.
- **Music only plays if there is a file for it**, see `frontend/src/features/arcade/music/README.md`. A button turns it off, and the browser remembers that.

Everything else in ADR 039 stays as it is.

## Alternatives

- Sending the height of a jump: more messages for something that every page can calculate.
- Gestures as part of the walk: a repeated wave would look like the same one, and standing players would have to send a walk.
- Only less glow: the arcade would still look flat, because the missing shadows were the reason.
- Music calculated by the browser: no file to load, but it would sound cheap.

## Consequences

- If somebody makes several gestures within one snapshot, the others only see the latest one.
- A second jump in the air may start a little later for the others.
- Shadows cost slow devices more than the reflection did. How smoothly a real phone paints them has not been measured yet.
