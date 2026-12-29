import type { RobotModel, Vertex } from "./shapes";

/** How far the robot is turned, in radians. */
export interface Pose {
  yaw: number;
  pitch: number;
}

/** A vertex on the canvas, with its final color. */
interface Point {
  x: number;
  y: number;
  /** The larger, the closer to the player. */
  depth: number;
  red: number;
  green: number;
  blue: number;
}

/** Leaves out points on the edge of a triangle only if they are outside. */
const tolerance = -0.00001;

function placeAndLight(
  vertex: Vertex,
  size: number,
  { yaw, pitch }: Pose,
): Point {
  const cosineYaw = Math.cos(yaw);
  const sineYaw = Math.sin(yaw);
  const cosinePitch = Math.cos(pitch);
  const sinePitch = Math.sin(pitch);

  const { x, y, z } = vertex;
  const turnedX = x * cosineYaw + z * sineYaw;
  const turnedZ = z * cosineYaw - x * sineYaw;
  const depth = turnedZ * cosinePitch + y * sinePitch;
  const scale = (size * 0.346) / (1 - depth * 0.064);

  const normalX = vertex.normalX * cosineYaw + vertex.normalZ * sineYaw;
  const turnedNormalZ = vertex.normalZ * cosineYaw - vertex.normalX * sineYaw;
  const normalY = vertex.normalY * cosinePitch - turnedNormalZ * sinePitch;
  const normalZ = turnedNormalZ * cosinePitch + vertex.normalY * sinePitch;
  const facing = (lightX: number, lightY: number, lightZ: number) =>
    Math.max(0, normalX * lightX + normalY * lightY + normalZ * lightZ);

  // White light from above, pink from behind and blue from the left.
  const diffuse =
    0.28 + 0.73 * facing(-0.54, 0.72, 0.43) + 0.19 * Math.max(0, normalY);
  const pinkEdge = facing(0.87, 0.37, -0.31) ** 3;
  const blueEdge = facing(-0.88, 0.22, -0.14) ** 3;
  const highlight =
    vertex.gloss *
    0.85 *
    (214 * facing(-0.407, 0.461, 0.787) ** 68 +
      63 * facing(0, 0.74, 0.674) ** 14 +
      76 * facing(0.65, 0.38, 0.657) ** 56);
  const brightness = diffuse * (1 - vertex.glow) + vertex.glow * 1.28;
  // Of the head on the chest
  const shadow = y < -0.58 && y > -0.91 && Math.abs(x) < 0.46 ? 0.58 : 1;

  return {
    x: size * 0.5 + turnedX * scale,
    y: size * 0.456 - (y * cosinePitch - turnedZ * sinePitch) * scale,
    depth,
    red:
      shadow *
      (vertex.red * brightness +
        highlight +
        pinkEdge * 165 +
        blueEdge * 53 +
        vertex.glow * 27 +
        5),
    green:
      shadow *
      (vertex.green * brightness +
        highlight +
        pinkEdge * 72 +
        blueEdge * 106 +
        vertex.glow * 22 +
        3),
    blue:
      shadow *
      (vertex.blue * brightness +
        highlight +
        pinkEdge * 234 +
        blueEdge * 180 +
        vertex.glow * 36 +
        17),
  };
}

/**
 * Calculates the picture without WebGL, so that it looks the same everywhere
 * and needs no library. A still picture is only calculated once.
 *
 * @param size width and height in pixels
 * @returns red, green, blue and opacity of every pixel
 */
export function paintRobot(
  { vertices, triangles }: RobotModel,
  size: number,
  pose: Pose,
): Uint8ClampedArray<ArrayBuffer> {
  const points = new Map(
    vertices.map((vertex) => [vertex, placeAndLight(vertex, size, pose)]),
  );
  const depths = new Float32Array(size * size).fill(-Infinity);
  const pixels = new Uint8ClampedArray(size * size * 4);

  for (const [first, second, third] of triangles) {
    const a = points.get(first);
    const b = points.get(second);
    const c = points.get(third);
    if (!a || !b || !c) continue;
    const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    if (Math.abs(area) < 0.00001) continue;

    const left = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x)));
    const right = Math.min(size - 1, Math.floor(Math.max(a.x, b.x, c.x)));
    const top = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y)));
    const bottom = Math.min(size - 1, Math.floor(Math.max(a.y, b.y, c.y)));
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const shareOfB =
          ((x - a.x) * (c.y - a.y) - (y - a.y) * (c.x - a.x)) / area;
        const shareOfC =
          ((y - a.y) * (b.x - a.x) - (x - a.x) * (b.y - a.y)) / area;
        const shareOfA = 1 - shareOfB - shareOfC;
        if (
          shareOfA < tolerance ||
          shareOfB < tolerance ||
          shareOfC < tolerance
        )
          continue;
        const place = y * size + x;
        const depth =
          shareOfA * a.depth + shareOfB * b.depth + shareOfC * c.depth;
        if (depth < (depths[place] ?? Infinity)) continue;
        depths[place] = depth;
        const pixel = place * 4;
        pixels[pixel] = shareOfA * a.red + shareOfB * b.red + shareOfC * c.red;
        pixels[pixel + 1] =
          shareOfA * a.green + shareOfB * b.green + shareOfC * c.green;
        pixels[pixel + 2] =
          shareOfA * a.blue + shareOfB * b.blue + shareOfC * c.blue;
        pixels[pixel + 3] = 255;
      }
    }
  }
  return pixels;
}
