import {
  Sculpture,
  type Place,
  type RobotModel,
} from "../../catalog/robot/shapes";
import { floor, placeOnMonitor, stage } from "./hall";

/** Position, normal, color, gloss and glow of every corner. */
export const numbersPerCorner = 11;

export interface Mesh {
  corners: Float32Array<ArrayBuffer>;
  /** Three corners for every triangle. */
  order: Uint32Array<ArrayBuffer>;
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

// The hall is made of the same material as the robots.
const shell = 0xe4dffc;
const joints = 0x1d1340;
const violet = 0x7a45ff;
const pink = 0xff2e8a;
const mint = 0x4dffe0;
const gold = 0xffc23d;

/** More than 1 shines so brightly that it also lights up what is around it. */
const neon = { glow: 1.7, gloss: 0 };

export const pillarDistance = 25;
const roofHeight = 19;
const roofRadius = 8;

/**
 * Carries the roof. Its foot is at 0, and the rib on top leads over the hall to
 * the ring in the middle.
 */
export function buildPillar(): RobotModel {
  const pillar = new Sculpture(0.75);
  pillar.addTurned(
    [
      [1.9, 0],
      [1.85, 0.5],
      [1.15, 1.1],
      [0.85, 2.2],
      [0.72, 5.5],
      [0.85, 9],
      [1.35, 10.6],
      [1.1, 11.4],
      [0, 11.8],
    ],
    shell,
    { depth: 1, detail: 32 },
  );
  pillar.addBody([0, 0.75, 0], [1.75, 0.22, 1.75], joints, { roundness: 0.8 });
  pillar.addBody([0, 10.5, 0], [1.5, 0.3, 1.5], joints, { roundness: 0.8 });
  const glowing = new Sculpture(0.75);
  for (const [height, radius, color] of [
    [1.02, 1.44, pink],
    [3.2, 0.86, violet],
    [3.6, 0.84, violet],
    [10.12, 1.4, mint],
  ] as const) {
    glowing.addRing(height, radius, radius, 0.075, color);
  }
  for (const vertex of glowing.vertices) Object.assign(vertex, neon);
  // The ribs of the roof, with a line of light below
  const reach = pillarDistance - roofRadius;
  const rib: Place[] = [
    [0, 11, 0],
    [0, 14, 1.6],
    [0, 16.8, reach * 0.35],
    [0, 18.5, reach * 0.68],
    [0, roofHeight, reach],
  ];
  pillar.addTube(rib, [0.62, 0.5, 0.42, 0.36, 0.32], shell, { detail: 12 });
  pillar.addTube(
    rib.map(([x, y, z], index) => [x, y - 0.44 + index * 0.03, z + 0.1]),
    [0.1, 0.1, 0.1, 0.1, 0.1],
    violet,
    { detail: 6, ...neon },
  );
  return join(pillar, glowing);
}

/** The ring in the middle of the roof, which all ribs lead to. */
export function buildRoof(): RobotModel {
  const roof = new Sculpture(1.3);
  roof.addRing(roofHeight, roofRadius, roofRadius, 0.6, shell);
  const lights = new Sculpture(1.3);
  lights.addRing(roofHeight - 0.62, roofRadius, roofRadius, 0.12, mint);
  lights.addRing(
    roofHeight - 0.1,
    roofRadius - 0.62,
    roofRadius - 0.62,
    0.1,
    pink,
  );
  for (const vertex of lights.vertices) Object.assign(vertex, neon);
  return join(roof, lights);
}

/** Floats above the stage and turns. In the middle is 0. */
export function buildHalo(radius: number, color: number): RobotModel {
  const halo = new Sculpture(1.6);
  halo.addRing(0, radius, radius, 0.09, color);
  for (const vertex of halo.vertices) Object.assign(vertex, neon);
  const cases = new Sculpture();
  for (let index = 0; index < 6; index++) {
    const angle = (index / 6) * 2 * Math.PI;
    cases.addBody(
      [Math.sin(angle) * radius, 0, Math.cos(angle) * radius],
      [0.3, 0.17, 0.3],
      shell,
      { roundness: 0.8, detail: 14 },
    );
  }
  return join(halo, cases);
}

/** The edge of the floor, and the platform for those who are elsewhere. */
export function buildGround(): RobotModel {
  const ground = new Sculpture();
  const addRing = (
    middle: { x: number; z: number },
    height: number,
    radius: number,
    thickness: number,
    color: number,
    glow: number,
  ) => {
    const ring = new Sculpture(1.5);
    ring.addRing(height, radius, radius, thickness, color);
    for (const vertex of ring.vertices) {
      vertex.x += middle.x;
      vertex.z += middle.z;
      vertex.glow = glow;
    }
    return ring;
  };
  return join(
    ground,
    addRing(floor, -0.25, floor.radius, 0.45, shell, 0),
    addRing(floor, 0.24, floor.radius, 0.08, pink, 1.8),
    addRing(floor, -0.75, floor.radius - 0.1, 0.12, violet, 1.8),
    addRing(stage, 0.02, stage.radius, 0.14, shell, 0),
    addRing(stage, 0.1, stage.radius - 0.16, 0.05, mint, 2),
  );
}

/** What the monitor hangs in, and the desk in front of it. */
export function buildMonitorFrame(): RobotModel {
  const frame = new Sculpture(0.75);
  /** Around the monitor, in even steps so that the corners stay narrow */
  const createLoop = (outwards: number, forwards: number): Place[] => {
    const loop: Place[] = [];
    const add = (alongWidth: number, alongHeight: number) => {
      const [x, y, z] = placeOnMonitor(alongWidth, alongHeight);
      loop.push([x, y, z + forwards]);
    };
    const side = outwards / 20;
    const upwards = outwards / 8.4;
    for (let step = 0; step < 20; step++) {
      add(-side + (step / 20) * (1 + 2 * side), -upwards);
    }
    for (let step = 0; step < 8; step++) {
      add(1 + side, -upwards + (step / 8) * (1 + 2 * upwards));
    }
    for (let step = 0; step < 20; step++) {
      add(1 + side - (step / 20) * (1 + 2 * side), 1 + upwards);
    }
    for (let step = 0; step <= 8; step++) {
      add(-side, 1 + upwards - (step / 8) * (1 + 2 * upwards));
    }
    return loop;
  };
  const addLoop = (
    outwards: number,
    forwards: number,
    thickness: number,
    color: number,
    glow = 0,
  ) => {
    const loop = createLoop(outwards, forwards);
    frame.addTube(
      loop,
      loop.map(() => thickness),
      color,
      { detail: 12, glow, gloss: glow ? 0 : 1 },
    );
  };
  addLoop(0.45, -0.1, 0.5, shell);
  addLoop(0.1, 0.25, 0.14, joints);
  addLoop(0.62, 0.36, 0.09, pink, 1.8);
  addLoop(1.15, -0.2, 0.13, violet, 1.6);

  // It stands on something that looks like the body of a robot.
  frame.addBody([0, 1.4, -34], [5.2, 1.7, 1.4], shell, {
    roundness: 0.5,
    detail: 44,
  });
  frame.addBody([0, 1.75, -33.6], [4.3, 0.55, 1.2], joints, {
    roundness: 0.5,
    detail: 36,
  });
  for (let index = -4; index <= 4; index++) {
    frame.addBody([index * 0.86, 1.75, -32.42], [0.3, 0.13, 0.06], mint, {
      glow: 1.5,
      roundness: 0.5,
      detail: 12,
    });
  }
  return frame;
}

/** Looks towards the entrance. */
export function buildDesk(): RobotModel {
  const desk = new Sculpture(0.7);
  desk.addBody([0, 0.42, 0], [1.05, 0.5, 0.42], shell, { roundness: 0.55 });
  desk.addBody([0, 0.98, 0.02], [1.75, 0.17, 0.72], joints, { roundness: 0.5 });
  desk.addBody([0, 1.08, 0.02], [1.66, 0.13, 0.64], shell, { roundness: 0.5 });
  desk.addBody([0, 1.19, 0.04], [0.72, 0.05, 0.42], mint, {
    roundness: 0.4,
    glow: 1.1,
  });
  desk.addBody([0, 0.5, 0.41], [0.55, 0.07, 0.05], pink, {
    roundness: 0.5,
    glow: 1.7,
  });
  desk.addBody([-1.15, 1.42, 0.05], [0.05, 0.25, 0.05], joints);
  desk.addBody([-1.15, 1.7, 0.05], [0.16, 0.16, 0.16], pink, { glow: 0.35 });
  for (const [index, color] of [gold, mint, pink].entries()) {
    desk.addBody(
      [0.95 + index * 0.3, 1.22, 0.1 - index * 0.08],
      [0.11, 0.07, 0.11],
      color,
      { glow: 0.7 },
    );
  }
  return desk;
}

/** For one of the robots, as large as a house. */
export function buildPedestal(): RobotModel {
  const pedestal = new Sculpture();
  pedestal.addTurned(
    [
      [3, 0],
      [2.95, 0.4],
      [2.5, 0.7],
      [2.45, 1.3],
      [2.7, 1.6],
      [2.4, 1.85],
      [0, 1.9],
    ],
    shell,
    { depth: 1 },
  );
  const light = new Sculpture();
  light.addRing(1, 2.52, 2.52, 0.09, gold);
  light.addRing(1.88, 1.7, 1.7, 0.09, gold);
  for (const vertex of light.vertices) Object.assign(vertex, neon);
  return join(pedestal, light);
}

export const portalMiddle = 2.45;
export const portalRadius = 1.85;

/** A gate that looks towards the entrance. */
export function buildPortal(): RobotModel {
  const portal = new Sculpture(0.8);
  const middle: Place = [0, portalMiddle, 0];
  portal.addHoop(middle, [2.2, 2.2], 0.33, shell);
  portal.addHoop([0, portalMiddle, 0.26], [2.2, 2.2], 0.09, violet, neon);
  portal.addHoop([0, portalMiddle, 0.06], [1.86, 1.86], 0.07, mint, neon);
  for (const angle of [0.9, -0.9, 2.25, -2.25]) {
    portal.addBody(
      [Math.sin(angle) * 2.24, portalMiddle + Math.cos(angle) * 2.24, 0],
      [0.5, 0.36, 0.44],
      joints,
      { roundness: 0.6, tilt: -angle, detail: 18 },
    );
  }
  portal.addBody([0, 0.1, 0.3], [2.3, 0.2, 1.7], shell, { roundness: 0.6 });
  portal.addBody([0, 0.24, 0.3], [1.9, 0.1, 1.35], joints, { roundness: 0.6 });
  portal.addBody([0, 0.12, 2], [1.3, 0.05, 0.05], mint, {
    roundness: 0.5,
    glow: 1.6,
  });
  return portal;
}

function join(...parts: readonly RobotModel[]): RobotModel {
  return {
    vertices: parts.flatMap(({ vertices }) => vertices),
    triangles: parts.flatMap(({ triangles }) => triangles),
  };
}
