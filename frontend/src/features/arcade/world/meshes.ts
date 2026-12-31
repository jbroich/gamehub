import type { RobotModel } from "../../catalog/robot/shapes";
import { Sculpture, type Place } from "../../catalog/robot/shapes";
import { wallDistance } from "./hall";

/** Position, normal, color, gloss and glow of every corner. */
export const numbersPerCorner = 11;

export interface Mesh {
  corners: Float32Array;
  /** Three corners for every triangle. */
  order: Uint32Array;
}

export function createMesh({ vertices, triangles }: RobotModel): Mesh {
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
      ],
      index * numbersPerCorner,
    );
  });
  return {
    corners,
    order: Uint32Array.from(
      triangles.flat().map((vertex) => indexes.get(vertex) ?? 0),
    ),
  };
}

interface Finish {
  gloss?: number;
  glow?: number;
}

/** Collects flat surfaces, which the round shapes of a robot cannot do. */
class Boxes implements RobotModel {
  readonly vertices: RobotModel["vertices"] = [];
  readonly triangles: RobotModel["triangles"] = [];

  /** @param corners counterclockwise for whoever sees the front */
  addSurface(
    corners: readonly [Place, Place, Place, Place],
    color: number,
    { gloss = 0.3, glow = 0 }: Finish = {},
  ) {
    const [origin, right, , up] = corners;
    const [ax, ay, az] = subtract(right, origin);
    const [bx, by, bz] = subtract(up, origin);
    const normal = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    const length = Math.hypot(...normal);
    const [first, second, third, fourth] = corners.map(([x, y, z]) => ({
      x,
      y,
      z,
      normalX: (normal[0] ?? 0) / length,
      normalY: (normal[1] ?? 0) / length,
      normalZ: (normal[2] ?? 0) / length,
      red: color >> 16,
      green: (color >> 8) & 255,
      blue: color & 255,
      gloss,
      glow,
    }));
    if (!first || !second || !third || !fourth) return;
    this.vertices.push(first, second, third, fourth);
    this.triangles.push([first, second, third], [first, third, fourth]);
  }

  /** @param lean how far the upper edge goes back */
  addBox(
    [centerX, centerY, centerZ]: Place,
    [width, height, depth]: Place,
    color: number,
    { lean = 0, ...finish }: Finish & { lean?: number } = {},
  ) {
    const corner = (x: number, y: number, z: number): Place => [
      centerX + (x * width) / 2,
      centerY + (y * height) / 2,
      centerZ + (z * depth) / 2 - ((y + 1) / 2) * lean,
    ];
    const add = (...corners: readonly [Place, Place, Place, Place]) =>
      this.addSurface(corners, color, finish);
    add(corner(-1, -1, 1), corner(1, -1, 1), corner(1, 1, 1), corner(-1, 1, 1));
    add(
      corner(1, -1, -1),
      corner(-1, -1, -1),
      corner(-1, 1, -1),
      corner(1, 1, -1),
    );
    add(corner(1, -1, 1), corner(1, -1, -1), corner(1, 1, -1), corner(1, 1, 1));
    add(
      corner(-1, -1, -1),
      corner(-1, -1, 1),
      corner(-1, 1, 1),
      corner(-1, 1, -1),
    );
    add(corner(-1, 1, 1), corner(1, 1, 1), corner(1, 1, -1), corner(-1, 1, -1));
  }
}

const subtract = (a: Place, b: Place): Place => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];

/** The same as in tokens.css, in the order of the machines. */
export const accentColors = [0x7234f5, 0xff2e67, 0x23b8f0, 0xffb347] as const;

/** The picture on the screen of a machine, compared to its place. */
export const screenArea = {
  width: 1.24,
  height: 0.775,
  /** Of the lower edge */
  bottom: 1.28,
  depth: 0.17,
  lean: 0.2,
} as const;

/** An arcade machine that looks towards the entrance. */
export function buildMachine(accentColor: number): RobotModel {
  const boxes = new Boxes();
  const cabinet = 0x241446;
  const dark = 0x120a26;
  boxes.addBox([0, 0.5, 0], [1.4, 1, 0.9], cabinet);
  boxes.addBox([0, 0.5, 0.46], [1.05, 0.6, 0.02], accentColor, { glow: 0.35 });
  boxes.addBox([0, 1.65, -0.24], [1.4, 1.3, 0.42], cabinet);
  // The frame of the screen
  boxes.addBox([0, 1.665, 0.06], [1.36, 1.07, 0.2], dark, {
    lean: 0.2,
    gloss: 1,
  });
  // Joystick and buttons
  boxes.addBox([0, 1.06, 0.34], [1.4, 0.12, 0.56], dark, { gloss: 0.8 });
  // The sign on top shines.
  boxes.addBox([0, 2.38, -0.05], [1.4, 0.26, 0.6], accentColor, { glow: 0.85 });
  for (const side of [-1, 1]) {
    boxes.addBox([side * 0.74, 1.26, -0.02], [0.08, 2.52, 0.98], accentColor, {
      glow: 0.12,
    });
  }

  const controls = new Sculpture(0.5);
  controls.addBody([-0.35, 1.2, 0.36], [0.025, 0.1, 0.025], 0xb9b2d6);
  controls.addBody([-0.35, 1.32, 0.36], [0.07, 0.07, 0.07], 0xff2e67);
  for (const [index, color] of [0xffe23f, 0x63ffcf, 0xff2e67].entries()) {
    controls.addBody(
      [0.12 + index * 0.18, 1.125, 0.4 - index * 0.05],
      [0.06, 0.03, 0.06],
      color,
      { glow: 0.5 },
    );
  }
  return {
    vertices: [...boxes.vertices, ...controls.vertices],
    triangles: [...boxes.triangles, ...controls.triangles],
  };
}

const wallHeight = 5;

/** Three walls with neon lights. Whoever is outside looks through them. */
export function buildWalls(hallLength: number): RobotModel {
  const boxes = new Boxes();
  const front = 4;
  const back = -hallLength;
  const left = -wallDistance;
  const right = wallDistance;
  const addWalls = (
    bottom: number,
    top: number,
    inwards: number,
    color: number,
    finish: Finish,
  ) => {
    const [west, east, north] = [
      left + inwards,
      right - inwards,
      back + inwards,
    ];
    boxes.addSurface(
      [
        [west, bottom, front],
        [west, bottom, north],
        [west, top, north],
        [west, top, front],
      ],
      color,
      finish,
    );
    boxes.addSurface(
      [
        [east, bottom, north],
        [east, bottom, front],
        [east, top, front],
        [east, top, north],
      ],
      color,
      finish,
    );
    boxes.addSurface(
      [
        [west, bottom, north],
        [east, bottom, north],
        [east, top, north],
        [west, top, north],
      ],
      color,
      finish,
    );
  };
  addWalls(0, wallHeight, 0, 0x2a1656, { gloss: 0.2 });
  addWalls(0, 0.09, 0.03, 0xff2e67, { glow: 1 });
  addWalls(3.3, 3.42, 0.03, 0xaa77ff, { glow: 1 });
  addWalls(3.62, 3.67, 0.03, 0x63ffcf, { glow: 1 });
  return boxes;
}
