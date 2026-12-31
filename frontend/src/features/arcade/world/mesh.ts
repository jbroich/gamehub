import type { Covering, HallModel } from "./Construction";
import type { Vector } from "./matrix";

/** Position, normal, color, gloss and glow, then the place on the covering. */
export const cornerSizes = [3, 3, 3, 2, 3] as const;
export const numbersPerCorner = 14;

const coveringNumbers: Record<Covering, number> = { PLATES: 1, WINDOWS: 2 };

export interface Mesh {
  corners: Float32Array<ArrayBuffer>;
  /** Three corners for every triangle. */
  order: Uint32Array<ArrayBuffer>;
  /** A ball around all of it */
  middle: Vector;
  radius: number;
}

/**
 * Counterclockwise from outside. The graphics card skips every triangle that it
 * sees the other way round, which is half of them.
 */
function turnOutwards([
  first,
  second,
  third,
]: HallModel["triangles"][number]): readonly HallModel["vertices"][number][] {
  const [aheadX, aheadY, aheadZ] = [
    second.x - first.x,
    second.y - first.y,
    second.z - first.z,
  ];
  const [asideX, asideY, asideZ] = [
    third.x - first.x,
    third.y - first.y,
    third.z - first.z,
  ];
  const corners = [first, second, third];
  const sum = (axis: "normalX" | "normalY" | "normalZ") =>
    corners.reduce((total, corner) => total + corner[axis], 0);
  const isOutwards =
    (aheadY * asideZ - aheadZ * asideY) * sum("normalX") +
      (aheadZ * asideX - aheadX * asideZ) * sum("normalY") +
      (aheadX * asideY - aheadY * asideX) * sum("normalZ") >=
    0;
  return isOutwards ? corners : [first, third, second];
}

export function createMesh({ vertices, triangles }: HallModel): Mesh {
  const corners = new Float32Array(vertices.length * numbersPerCorner);
  const indexes = new Map(vertices.map((vertex, index) => [vertex, index]));
  vertices.forEach((vertex, index) => {
    corners.set(
      [
        vertex.x,
        vertex.y,
        vertex.z,
        vertex.normalX,
        vertex.normalY,
        vertex.normalZ,
        vertex.red / 255,
        vertex.green / 255,
        vertex.blue / 255,
        vertex.gloss,
        vertex.glow,
        vertex.along ?? 0,
        vertex.upwards ?? 0,
        vertex.covering ? coveringNumbers[vertex.covering] : 0,
      ],
      index * numbersPerCorner,
    );
  });
  const findMiddle = (axis: "x" | "y" | "z") => {
    let [lowest, highest] = [Infinity, -Infinity];
    for (const vertex of vertices) {
      lowest = Math.min(lowest, vertex[axis]);
      highest = Math.max(highest, vertex[axis]);
    }
    return vertices.length > 0 ? (lowest + highest) / 2 : 0;
  };
  const middle = [findMiddle("x"), findMiddle("y"), findMiddle("z")] as const;
  let radius = 0;
  for (const { x, y, z } of vertices) {
    radius = Math.max(
      radius,
      Math.hypot(x - middle[0], y - middle[1], z - middle[2]),
    );
  }
  return {
    corners,
    order: Uint32Array.from(
      triangles.flatMap(turnOutwards).map((vertex) => indexes.get(vertex) ?? 0),
    ),
    middle,
    radius,
  };
}
