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

// The playground is made of the same material as the robots.
const cream = 0xfbf3e6;
const violet = 0x7651ee;
const lilac = 0xb9a5ff;
const joints = 0x2b2350;
const orange = 0xff8b3d;
const coral = 0xff6b62;
const teal = 0x2fc3b8;
const gold = 0xffc23d;
const lamp = 0xfff1cf;

/** For what does not shine: rubber, earth and leaves. */
const matte = { gloss: 0.05 };
const satin = { gloss: 0.45 };

const moveBy = (
  model: RobotModel,
  [moveX, moveY, moveZ]: Place,
): RobotModel => {
  for (const vertex of model.vertices) {
    vertex.x += moveX;
    vertex.y += moveY;
    vertex.z += moveZ;
  }
  return model;
};

/** The same numbers every time, so that the playground always looks the same. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** Floats in the sky, with a soft edge that nobody falls over. */
export function buildGround(): RobotModel {
  const ground = new Sculpture();
  const { radius } = floor;
  const addRing = (
    height: number,
    ringRadius: number,
    thickness: number,
    color: number,
    fineness = 1.5,
  ) => {
    const ring = new Sculpture(fineness);
    ring.addRing(height, ringRadius, ringRadius, thickness, color);
    return ring;
  };
  ground.addTurned(
    [
      [radius + 0.2, -0.5],
      [radius + 0.5, -1.2],
      [radius - 0.6, -2.4],
      [radius - 5, -4.2],
      [radius - 12, -6.6],
      [6, -9],
      [0, -9.6],
    ],
    cream,
    { depth: 1, detail: 80, ...satin },
  );
  // Posts with a rail, which is open where players come in
  const railing = new Sculpture(0.6);
  const postCount = 46;
  for (let index = 0; index < postCount; index++) {
    const angle = ((index + 0.5) / postCount) * 2 * Math.PI;
    const x = Math.sin(angle) * (radius - 0.5);
    const z = Math.cos(angle) * (radius - 0.5);
    railing.addBody([x, 0.6, z], [0.11, 0.62, 0.11], cream, {
      roundness: 0.6,
      detail: 14,
    });
    railing.addBody(
      [x, 1.24, z],
      [0.2, 0.2, 0.2],
      index % 2 ? orange : violet,
      { detail: 16 },
    );
  }
  return moveBy(
    join(
      ground,
      railing,
      addRing(-0.2, radius + 0.1, 0.5, violet),
      addRing(-1.3, radius + 0.42, 0.16, orange),
      addRing(0.95, radius - 0.5, 0.06, lilac, 1.5),
      addRing(0.55, radius - 0.5, 0.045, lilac, 1.5),
    ),
    [floor.x, 0, floor.z],
  );
}

/** Three steps for those who are elsewhere, see `placeOnStage`. */
export function buildStage(): RobotModel {
  const steps = new Sculpture(0.7);
  for (const [row, count] of [5, 6, 7].entries()) {
    const height = 0.25 + row * 0.75;
    const middle = stage.z + 1.5 - row * 1.5;
    const width = count * 0.7 + 0.25;
    steps.addBody(
      [stage.x, height / 2 - 0.1, middle],
      [width, height / 2 + 0.08, 0.78],
      row % 2 ? violet : joints,
      { roundness: 0.24, detail: 56, ...satin },
    );
    steps.addBody(
      [stage.x, height - 0.13, middle + 0.72],
      [width - 0.35, 0.055, 0.08],
      0x9fe4ff,
      { roundness: 0.4, detail: 24, glow: 0.8 },
    );
  }
  const edge = new Sculpture(1.2);
  edge.addRing(0.02, stage.radius, stage.radius, 0.16, violet);
  return join(steps, moveBy(edge, [stage.x, 0, stage.z]));
}

/** What the monitor hangs in: a television that is much too large. */
export function buildMonitorFrame(): RobotModel {
  const frame = new Sculpture(0.6);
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
    gloss = 1,
  ) => {
    const loop = createLoop(outwards, forwards);
    frame.addTube(
      loop,
      loop.map(() => thickness),
      color,
      { detail: 16, gloss },
    );
  };
  addLoop(0.16, 0.12, 0.24, joints, 0.3);
  addLoop(0.72, 0, 0.62, cream);
  addLoop(1.32, -0.35, 0.42, violet);
  // Its back, which hides the sky between the tubes
  for (let column = 0; column < 9; column++) {
    const [x, y, z] = placeOnMonitor((column + 0.5) / 9, 0.5);
    frame.addBody([x, y, z - 1.5], [1.7, 5.1, 0.7], violet, {
      roundness: 0.5,
      ...satin,
    });
  }
  // Large screws in the corners
  for (const alongWidth of [-0.036, 1.036]) {
    for (const alongHeight of [-0.085, 1.085]) {
      const [x, y, z] = placeOnMonitor(alongWidth, alongHeight);
      frame.addBody([x, y, z + 0.6], [0.34, 0.34, 0.14], gold);
      frame.addBody([x, y, z + 0.73], [0.22, 0.05, 0.05], joints, {
        tilt: 0.7,
        roundness: 0.5,
      });
    }
  }
  // Loudspeakers at both sides, and an aerial like on old televisions
  for (const side of [-1, 1]) {
    const [x, , z] = placeOnMonitor(0.5 + side * 0.61, 0.5);
    for (const [height, size] of [
      [5.6, 1.35],
      [8.7, 1.35],
      [11.1, 0.8],
    ] as const) {
      const heading = -side * 0.4;
      const place = (forwards: number): Place => [
        x + Math.sin(heading) * forwards,
        height,
        z + 0.6 + Math.cos(heading) * forwards,
      ];
      frame.addBody(place(-0.7), [size, size, 1.1], cream, { detail: 36 });
      frame.addHoop(place(0.3), [size * 0.74, size * 0.74], 0.13, orange);
      frame.addBody(place(0.16), [size * 0.7, size * 0.7, 0.2], joints, {
        gloss: 0.25,
      });
      frame.addBody(place(0.32), [size * 0.3, size * 0.3, 0.2], lilac);
    }
    frame.addTube(
      [
        [side * 0.6, 13.7, -33.6],
        [side * 1.8, 15, -33.7],
        [side * 3.4, 17.2, -33.8],
      ],
      [0.16, 0.11, 0.08],
      cream,
    );
    frame.addBody([side * 3.45, 17.35, -33.8], [0.42, 0.42, 0.42], coral);
  }
  frame.addBody([0, 13.7, -33.7], [1.6, 0.6, 0.8], violet, { roundness: 0.6 });

  // It stands on two strong feet.
  for (const side of [-1, 1]) {
    frame.addTube(
      [
        [side * 3.6, 3.7, -33.9],
        [side * 4.2, 2.2, -33.7],
        [side * 4.9, 0.7, -33],
      ],
      [0.8, 0.62, 0.7],
      joints,
      { ...satin, detail: 22 },
    );
    frame.addBody([side * 5, 0.32, -32.7], [1.6, 0.42, 1.5], cream, {
      roundness: 0.6,
    });
    frame.addBody([side * 5, 0.62, -32.6], [0.9, 0.22, 0.85], orange, {
      roundness: 0.7,
    });
  }
  frame.addBody([0, 1.5, -34], [2.6, 1.8, 1], violet, { roundness: 0.55 });
  for (let index = -2; index <= 2; index++) {
    frame.addBody([index * 0.75, 1.8, -32.95], [0.24, 0.62, 0.12], joints, {
      roundness: 0.5,
      ...satin,
    });
  }
  return frame;
}

/** Looks towards the entrance. */
export function buildDesk(): RobotModel {
  const desk = new Sculpture(0.7);
  desk.addTurned(
    [
      [0.9, 0],
      [0.85, 0.12],
      [0.5, 0.3],
      [0.42, 0.62],
      [0.7, 0.86],
      [0, 0.92],
    ],
    violet,
    { depth: 0.8, detail: 32 },
  );
  desk.addBody([0, 1, 0], [1.9, 0.17, 0.78], cream, {
    roundness: 0.5,
    detail: 40,
  });
  desk.addBody([0, 0.93, 0], [1.96, 0.09, 0.84], orange, {
    roundness: 0.5,
    detail: 40,
  });
  desk.addBody([0, 1.15, -0.05], [0.68, 0.06, 0.42], joints, {
    roundness: 0.4,
    ...satin,
  });
  for (let index = 0; index < 8; index++) {
    desk.addBody(
      [-0.42 + (index % 4) * 0.28, 1.21, -0.18 + Math.floor(index / 4) * 0.26],
      [0.1, 0.05, 0.09],
      [lamp, teal, lilac, coral][index % 4] ?? lamp,
      { roundness: 0.5, detail: 12 },
    );
  }
  // A joystick like in the good old days
  desk.addBody([-1.25, 1.17, 0], [0.32, 0.08, 0.32], joints, satin);
  desk.addTube(
    [
      [-1.25, 1.2, 0],
      [-1.2, 1.45, 0.03],
      [-1.12, 1.68, 0.05],
    ],
    [0.06, 0.05, 0.05],
    cream,
  );
  desk.addBody([-1.1, 1.78, 0.05], [0.2, 0.2, 0.2], coral);
  for (const [index, color] of [gold, teal, coral].entries()) {
    const x = 1 + index * 0.32;
    const z = 0.16 - index * 0.13;
    desk.addBody([x, 1.16, z], [0.15, 0.05, 0.15], joints, { detail: 16 });
    desk.addBody([x, 1.21, z], [0.115, 0.08, 0.115], color, { detail: 16 });
  }
  return desk;
}

/** For one of the robots, as large as a house. */
export function buildPedestal(): RobotModel {
  const pedestal = new Sculpture(0.8);
  pedestal.addTurned(
    [
      [3.3, 0],
      [3.25, 0.35],
      [2.75, 0.6],
      [2.6, 1.2],
      [2.75, 1.55],
      [2.5, 1.85],
      [0, 1.9],
    ],
    cream,
    { depth: 1 },
  );
  pedestal.addRing(0.55, 2.86, 2.86, 0.13, violet);
  pedestal.addRing(1.62, 2.76, 2.76, 0.12, gold);
  const starCount = 12;
  for (let index = 0; index < starCount; index++) {
    const turn = (index / starCount) * 2 * Math.PI;
    pedestal.addPlate(
      [Math.sin(turn) * 2.63, 1.08, Math.cos(turn) * 2.63],
      star,
      0.07,
      gold,
      { turn },
    );
  }
  return pedestal;
}

const star = Array.from({ length: 10 }, (_, index) => {
  const angle = Math.PI / 2 + (index * Math.PI) / 5;
  const radius = index % 2 === 0 ? 0.3 : 0.15;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
});

export const portalMiddle = 2.45;
export const portalRadius = 1.85;

/**
 * A gate that looks towards the entrance.
 *
 * @param index so that they do not all have the same color
 */
export function buildPortal(index: number): RobotModel {
  const color = [orange, teal, violet, coral, gold, teal][index % 6] ?? orange;
  const portal = new Sculpture(0.6);
  const middle: Place = [0, portalMiddle, 0];
  portal.addHoop(middle, [2.28, 2.28], 0.42, cream);
  portal.addHoop([0, portalMiddle, 0.16], [1.95, 1.95], 0.17, color);
  portal.addHoop([0, portalMiddle, -0.2], [2.45, 2.45], 0.32, joints, satin);
  // Eight clamps hold it together.
  for (let clamp = 0; clamp < 8; clamp++) {
    const angle = ((clamp + 0.5) / 8) * 2 * Math.PI;
    const place = (radius: number, z: number): Place => [
      Math.sin(angle) * radius,
      portalMiddle + Math.cos(angle) * radius,
      z,
    ];
    portal.addBody(place(2.34, 0.04), [0.24, 0.5, 0.52], color, {
      roundness: 0.5,
      tilt: -angle,
      detail: 20,
    });
    portal.addBody(place(2.34, 0.53), [0.1, 0.1, 0.06], gold, { detail: 12 });
  }
  // Something to walk up to it
  portal.addBody([0, 0.08, 0.5], [2.5, 0.2, 2.1], joints, {
    roundness: 0.4,
    detail: 40,
    ...satin,
  });
  portal.addBody([0, 0.2, 0.45], [2.2, 0.16, 1.7], cream, {
    roundness: 0.4,
    detail: 40,
  });
  for (let stripe = -2; stripe <= 2; stripe++) {
    portal.addBody([stripe * 0.62, 0.35, 0.95], [0.13, 0.03, 0.75], color, {
      roundness: 0.5,
      detail: 16,
      ...matte,
    });
  }
  // Hoses at both sides
  for (const side of [-1, 1]) {
    portal.addTube(
      [
        [side * 2.5, 2, -0.3],
        [side * 3.05, 1.5, -0.35],
        [side * 2.9, 0.6, -0.3],
        [side * 2.2, 0.15, -0.3],
      ],
      [0.17, 0.17, 0.17, 0.17],
      joints,
      satin,
    );
    portal.addBody([side * 2.62, 1.92, -0.3], [0.26, 0.26, 0.26], gold);
  }
  return portal;
}

/** In a pot, with round leaves like balls of wool. */
export function buildTree(seed: number): RobotModel {
  const random = createRandom(seed * 7919 + 13);
  const tree = new Sculpture(0.55);
  const potColor = [orange, violet, teal][seed % 3] ?? orange;
  tree.addTurned(
    [
      [0.85, 0],
      [1.05, 0.5],
      [1.2, 1],
      [1.32, 1.08],
      [1.3, 1.28],
      [1.08, 1.26],
      [1, 1.12],
      [0, 1.14],
    ],
    potColor,
    { depth: 1, detail: 36 },
  );
  tree.addBody([0, 1.1, 0], [1.02, 0.14, 1.02], 0x5a3a35, matte);
  const height = 3.4 + random() * 1.4;
  const bend = random() * 0.8 - 0.4;
  tree.addTube(
    [
      [0, 1, 0],
      [bend * 0.4, 1 + height * 0.35, 0],
      [bend, 1 + height * 0.75, 0.1],
    ],
    [0.26, 0.2, 0.15],
    0x8a5a44,
    satin,
  );
  const leaves = [0x3fae7c, 0x59c386, 0x2f9a78];
  const top = 1 + height * 0.85;
  tree.addBody([bend, top, 0], [1.25, 1.1, 1.25], leaves[0] ?? 0, {
    detail: 30,
    ...matte,
  });
  for (let index = 0; index < 9; index++) {
    const angle = (index / 9) * 2 * Math.PI + random();
    const size = 0.6 + random() * 0.45;
    tree.addBody(
      [
        bend + Math.sin(angle) * 0.95,
        top + random() * 1.5 - 0.55,
        Math.cos(angle) * 0.95,
      ],
      [size, size * 0.9, size],
      leaves[index % 3] ?? 0,
      { detail: 22, ...matte },
    );
  }
  for (let index = 0; index < 7; index++) {
    const angle = random() * 2 * Math.PI;
    tree.addBody(
      [
        bend + Math.sin(angle) * 1.62,
        top + random() * 1.3 - 0.4,
        Math.cos(angle) * 1.62,
      ],
      [0.17, 0.17, 0.17],
      seed % 2 ? gold : coral,
      { detail: 14 },
    );
  }
  return tree;
}

/** A long box with bushes and flowers. */
export function buildPlanter(seed: number): RobotModel {
  const random = createRandom(seed * 104729 + 7);
  const planter = new Sculpture(0.45);
  planter.addBody([0, 0.36, 0], [1.9, 0.42, 0.62], cream, {
    roundness: 0.4,
    detail: 40,
  });
  planter.addBody([0, 0.68, 0], [1.98, 0.12, 0.7], seed % 2 ? teal : orange, {
    roundness: 0.4,
    detail: 40,
  });
  for (let index = 0; index < 6; index++) {
    const size = 0.42 + random() * 0.2;
    planter.addBody(
      [-1.4 + index * 0.56, 0.85 + random() * 0.15, random() * 0.2 - 0.1],
      [size, size, size],
      index % 2 ? 0x59c386 : 0x3fae7c,
      matte,
    );
  }
  for (let index = 0; index < 8; index++) {
    const x = -1.5 + index * 0.43;
    const y = 1.35 + random() * 0.25;
    const z = 0.2 + random() * 0.25;
    const color = [coral, gold, lilac][index % 3] ?? coral;
    planter.addTube(
      [
        [x, 0.8, z * 0.5],
        [x, y, z],
      ],
      [0.03, 0.03],
      0x2f9a78,
      { detail: 6 },
    );
    for (let leaf = 0; leaf < 5; leaf++) {
      const angle = (leaf / 5) * 2 * Math.PI;
      planter.addBody(
        [x + Math.sin(angle) * 0.1, y + Math.cos(angle) * 0.1, z],
        [0.075, 0.075, 0.04],
        color,
        { detail: 10, ...satin },
      );
    }
    planter.addBody([x, y, z + 0.03], [0.055, 0.055, 0.04], lamp, {
      detail: 10,
    });
  }
  return planter;
}

/** A small lantern on a tall post. */
export function buildLantern(): RobotModel {
  const lantern = new Sculpture(0.55);
  lantern.addTurned(
    [
      [0.5, 0],
      [0.45, 0.2],
      [0.16, 0.5],
      [0.12, 2.5],
      [0.16, 3.6],
      [0, 3.7],
    ],
    joints,
    { depth: 1, detail: 20, ...satin },
  );
  lantern.addBody([0, 4.05, 0], [0.42, 0.46, 0.42], lamp, { glow: 0.85 });
  lantern.addBody([0, 4.5, 0], [0.5, 0.14, 0.5], violet, { roundness: 0.7 });
  lantern.addBody([0, 3.66, 0], [0.34, 0.1, 0.34], violet, { roundness: 0.7 });
  return lantern;
}

/** Floats far away. */
export function buildIsland(seed: number): RobotModel {
  const random = createRandom(seed * 7907 + 3);
  const island = new Sculpture(0.5);
  island.addTurned(
    [
      [0, -7.5],
      [1.6, -6],
      [3, -3.8],
      [5.6, -1.6],
      [7, -0.3],
      [6.6, 0.2],
    ],
    0x8d6a8f,
    {
      depth: 0.9,
      detail: 40,
      ...matte,
      bend: ([x, y, z]) => {
        // Rocks have edges.
        const angle = Math.atan2(x, z);
        const bump =
          1 + 0.12 * Math.sin(angle * 5 + y) + 0.07 * Math.sin(angle * 11 - y);
        return [x * bump, y, z * bump];
      },
    },
  );
  island.addBody([0, 0, 0], [7.1, 1.1, 6.4], 0x5fc48a, {
    roundness: 0.8,
    detail: 40,
    ...matte,
  });
  for (let index = 0; index < 7; index++) {
    const angle = random() * 2 * Math.PI;
    const distance = random() * 4.4;
    const x = Math.sin(angle) * distance;
    const z = Math.cos(angle) * distance;
    const size = 0.9 + random() * 0.9;
    island.addTube(
      [
        [x, 0.6, z],
        [x, 1.4 + size, z],
      ],
      [0.22, 0.16],
      0x8a5a44,
      satin,
    );
    island.addBody(
      [x, 1.7 + size * 1.5, z],
      [size, size * 1.15, size],
      0x3fae7c,
      matte,
    );
    island.addBody(
      [x + size * 0.4, 1.4 + size * 1.4, z + size * 0.4],
      [size * 0.7, size * 0.7, size * 0.7],
      0x59c386,
      matte,
    );
  }
  // A small round house
  island.addTurned(
    [
      [1.35, 0.8],
      [1.45, 1.6],
      [1.3, 2.9],
      [0, 3],
    ],
    cream,
    { depth: 1, detail: 28 },
  );
  island.addTurned(
    [
      [1.9, 2.7],
      [1.5, 3.4],
      [0.7, 4.5],
      [0, 5.2],
    ],
    seed % 2 ? coral : violet,
    { depth: 1, detail: 28 },
  );
  island.addBody([0, 1.9, 1.42], [0.34, 0.4, 0.1], lamp, { glow: 0.8 });
  return island;
}

/** A balloon with stripes that carries a small basket. */
export function buildBalloon(seed: number): RobotModel {
  const [first, second] = (
    [
      [coral, cream],
      [violet, gold],
      [teal, cream],
    ] as const
  )[seed % 3] ?? [coral, cream];
  const balloon = new Sculpture(0.65);
  balloon.addTurned(
    [
      [0.7, -4.2],
      [1.5, -3],
      [3, -0.8],
      [3.5, 1.2],
      [2.7, 3],
      [1.2, 3.9],
      [0, 4.05],
    ],
    first,
    { depth: 1, detail: 48, ...satin },
  );
  for (const vertex of balloon.vertices) {
    const angle = Math.atan2(vertex.x, vertex.z) + Math.PI;
    if (Math.floor((angle / (2 * Math.PI)) * 12) % 2 === 0) continue;
    vertex.red = second >> 16;
    vertex.green = (second >> 8) & 255;
    vertex.blue = second & 255;
  }
  const basket = new Sculpture(0.7);
  for (const [x, z] of [
    [-0.5, -0.5],
    [0.5, -0.5],
    [-0.5, 0.5],
    [0.5, 0.5],
  ] as const) {
    basket.addTube(
      [
        [x, -5.6, z],
        [x * 1.2, -4, z * 1.2],
      ],
      [0.04, 0.04],
      joints,
      { detail: 6 },
    );
  }
  basket.addBody([0, -6, 0], [0.75, 0.6, 0.75], 0xb0764a, {
    roundness: 0.5,
    ...matte,
  });
  basket.addBody([0, -5.5, 0], [0.82, 0.12, 0.82], gold, { roundness: 0.5 });
  return join(balloon, basket);
}

/** Like cotton wool. */
export function buildCloud(seed: number): RobotModel {
  const random = createRandom(seed * 6151 + 11);
  const cloud = new Sculpture(0.6);
  const count = 9;
  for (let index = 0; index < count; index++) {
    const share = index / (count - 1) - 0.5;
    const size = 1.5 + (1 - Math.abs(share) * 1.6) * 1.7 + random() * 0.7;
    cloud.addBody(
      [share * 13, size * 0.45 + random() * 0.6, random() * 3.4 - 1.7],
      [size * 1.15, size * 0.85, size],
      0xfff6f2,
      { gloss: 0, glow: 0.12, detail: 24 },
    );
  }
  return cloud;
}

function join(...parts: readonly RobotModel[]): RobotModel {
  return {
    vertices: parts.flatMap(({ vertices }) => vertices),
    triangles: parts.flatMap(({ triangles }) => triangles),
  };
}
