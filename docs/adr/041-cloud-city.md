# ADR 041: A City Above the Clouds With Hard Edges

Status: Accepted · 2026-12-31 · Supersedes the parts of ADR 040 about the playground in the evening sky

## Context

The project owner asked for the arcade of ADR 040 to become a futuristic city of robots in the clouds, with clouds like those in another project of theirs. Everything in the arcade was built from the same soft bodies as the robots, so it looked round and simple.

## Decision

- **The arcade is a platform above the clouds**, on a bright morning. Around it are towers, small floating islands, a train and flying taxis. They are decoration: nobody can go there.
- **Buildings and machines have their own building kit**, `Construction.ts`, for beveled blocks, plates and profiles with hard edges. The soft bodies stay with the robots, which stand out more that way.
- **Joints, vents, screws and windows are calculated for every pixel.** They need no triangles and no image files, and disappear softly in the distance.
- **Clouds consist of two parts.** The sea of clouds below is a relief that the graphics card calculates once. The clouds above it are flat pictures that always face the camera, from one image file of 160 kB. It contains every cloud lit from six sides, so that the light fits the sun. The arcade starts without waiting for the file.
- **Only what can be seen is painted**: nothing outside the picture, near things first, no sides of buildings that look away. The shadows of everything that never moves are painted once. This pays for the details.

It is still painted with WebGL and without a library. Everything else in ADR 040 stays as it is.

## Alternatives

- Finished 3D models from files: more to load, licenses to check, and a loader or a library.
- Clouds calculated in space: they look best, but are far too slow for phones and devices without a graphics card.
- Only the flat pictures as clouds: the platform would float above an empty area, because pictures that face the camera look wrong from above.

## Consequences

- Whatever belongs to the hall has to be closed on all sides, because the inside is not painted. Robots are an exception, since hats can be open.
- Without a graphics card, a picture takes as long as before: 0.17 seconds in the same measurement, both before and after the change. How smoothly a real phone paints it has still not been measured.
