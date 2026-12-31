import type { Place } from "../../catalog/robot/shapes";
import { Construction, createRandom, type HallModel } from "./Construction";
import { floor, placeOnStage, stage, stagePlaceCount } from "./hall";
import {
  coral,
  createPlating,
  gold,
  graphite,
  lamp,
  leaves,
  lit,
  matte,
  metal,
  orange,
  pearl,
  porcelain,
  satin,
  signal,
  steel,
  teal,
  violet,
} from "./materials";

const fullCircle = [0, 2 * Math.PI] as const;

/** Floats above the clouds, on a hull like that of a ship. */
export function buildGround(): HallModel {
  const ground = new Construction(0.5);
  const { radius } = floor;
  ground.arrange({ at: [floor.x, 0, floor.z] }, () => {
    ground.addProfile(
      [
        [0, -24],
        [1.4, -22],
        [1.8, -17],
        [4.2, -15.6],
        [4.8, -12.6],
        [9.5, -11],
        [10.2, -8.6],
        [17.5, -7],
        [18.4, -5],
        [24.6, -3.8],
        [25.4, -2.7],
        [radius + 0.9, -2.2],
        [radius + 1.5, -1.5],
        [radius + 1.5, -0.6],
        [radius + 0.9, -0.08],
        [radius - 0.2, -0.03],
      ],
      porcelain,
      { sides: 72, ...createPlating(0.55) },
    );
    ground.addFlatArc(
      [radius + 1.35, radius + 1.75],
      -1.05,
      0.16,
      fullCircle,
      gold,
      metal,
    );
    ground.addFlatArc(
      [radius - 0.15, radius + 0.35],
      0.06,
      0.1,
      fullCircle,
      graphite,
      satin,
    );
    ground.repeatAround(24, (index) => {
      // Machines around the edge
      const isLarge = index % 2 === 0;
      ground.addBlock(
        [0, -1.05, radius + 1.75],
        [isLarge ? 1.7 : 1.1, 0.62, 0.42],
        isLarge ? pearl : graphite,
        { bevel: 0.12, top: [0.86, 0.8], ...createPlating(1.4) },
      );
      if (isLarge) {
        ground.addBlock(
          [0, -1.12, radius + 2.16],
          [1, 0.07, 0.06],
          signal,
          lit,
        );
        for (let fin = -3; fin <= 3; fin++) {
          ground.addBlock(
            [fin * 0.34, -1.95, radius + 1.3],
            [0.07, 0.42, 0.55],
            graphite,
            { bevel: 0.02, shift: [0, 0.4], ...satin },
          );
        }
      } else {
        ground.arrange(
          { at: [0, -1.05, radius + 2.1], pitch: Math.PI / 2 },
          () =>
            ground.addProfile(
              [
                [0.34, -0.1],
                [0.34, 0.16],
                [0.26, 0.16],
                [0.22, 0.02],
                [0, 0.02],
              ],
              gold,
              { sides: 14, ...metal },
            ),
        );
      }
      // Ribs below the hull
      ground.addBlock([0, -5.4, 20.6], [0.2, 0.9, 3.6], graphite, {
        top: [1, 0.7],
        shift: [0, 2],
        ...satin,
      });
    });
    addRailing(ground, radius);
    // Arms with engines that keep it in the air
    ground.repeatAround(
      6,
      () => {
        for (const height of [-1.5, -2.4]) {
          ground.addTube(
            [
              [height + 2, height, radius + 0.6],
              [(height + 2) * 0.6, height - 0.2, radius + 3],
              [0, -1.9, radius + 5.6],
            ],
            [0.22, 0.2, 0.2],
            graphite,
            satin,
          );
        }
        ground.addBlock(
          [0, -1.7, radius + 3],
          [0.32, 0.24, 2.6],
          pearl,
          createPlating(1.6),
        );
        ground.arrange({ at: [0, -1.9, radius + 6.6] }, () => {
          ground.addProfile(
            [
              [0.9, -2],
              [1.25, -1.5],
              [1.35, -0.4],
              [1.7, -0.2],
              [1.7, 0.5],
              [1.35, 0.7],
              [1.1, 1.3],
              [0.35, 1.7],
              [0.3, 2.6],
              [0, 2.7],
            ],
            pearl,
            { sides: 20, isFaceted: false, ...createPlating(1.5) },
          );
          ground.addFlatArc([1.6, 1.84], 0.15, 0.1, fullCircle, gold, metal);
          ground.addProfile(
            [
              [0, -2.3],
              [0.75, -2.2],
              [0.88, -1.9],
            ],
            signal,
            { sides: 20, ...lit },
          );
          ground.repeatAround(5, () =>
            ground.addBlock([0, 0.1, 1.75], [0.08, 0.95, 0.5], violet, {
              top: [1, 0.3],
              shift: [0, -0.2],
              bevel: 0.03,
              ...satin,
            }),
          );
        });
      },
      0.5,
    );
  });
  return ground;
}

function addRailing(ground: Construction, radius: number) {
  const postCount = 48;
  ground.repeatAround(postCount, (index) => {
    ground.addBlock([0, 0.62, radius - 0.35], [0.09, 0.62, 0.14], pearl, {
      top: [0.7, 0.55],
      shift: [0, 0.22],
      ...satin,
    });
    ground.addBlock(
      [0, 0.12, radius - 0.35],
      [0.17, 0.12, 0.24],
      graphite,
      satin,
    );
    ground.addBlock(
      [0, 1.27, radius - 0.13],
      [0.07, 0.05, 0.09],
      index % 4 === 0 ? signal : gold,
      index % 4 === 0 ? lit : metal,
    );
  });
  const step = (2 * Math.PI) / postCount;
  for (let index = 0; index < postCount; index++) {
    const angles = [index * step + 0.012, (index + 1) * step - 0.012] as const;
    const steps = { steps: 3, bevel: 0.02 };
    // Every second one is closed, the others have two bars.
    if (index % 2 === 0) {
      ground.addFlatArc(
        [radius - 0.32, radius - 0.24],
        0.66,
        0.26,
        angles,
        porcelain,
        { ...steps, ...createPlating(2.2) },
      );
    } else {
      for (const height of [0.45, 0.8]) {
        ground.addFlatArc(
          [radius - 0.31, radius - 0.25],
          height,
          0.03,
          angles,
          steel,
          { ...steps, bevel: 0.01, ...metal },
        );
      }
    }
  }
  ground.addFlatArc(
    [radius - 0.24, radius - 0.02],
    1.2,
    0.045,
    fullCircle,
    graphite,
    { bevel: 0.03, ...satin },
  );
}

/** A projector with three steps for those who are elsewhere, see `placeOnStage`. */
export function buildStage(): HallModel {
  const steps = new Construction(0.6);
  for (const [row, count] of [5, 6, 7].entries()) {
    const height = 0.25 + row * 0.75;
    const middle = stage.z + 1.5 - row * 1.5;
    const width = count * 0.7 + 0.25;
    steps.addBlock(
      [stage.x, height / 2 - 0.04, middle],
      [width, height / 2 + 0.03, 0.78],
      graphite,
      { bevel: 0.07, ...createPlating(1.3, 0.5) },
    );
    steps.addBlock(
      [stage.x, height - 0.02, middle - 0.02],
      [width - 0.12, 0.025, 0.66],
      porcelain,
      createPlating(1.6, 0.4),
    );
    steps.addBlock(
      [stage.x, height - 0.1, middle + 0.77],
      [width - 0.3, 0.025, 0.03],
      signal,
      lit,
    );
    // Vents below the light, and gold at the ends
    const ventCount = count * 2;
    for (let vent = 0; vent < ventCount && row > 0; vent++) {
      steps.addBlock(
        [
          stage.x + ((vent + 0.5) / ventCount - 0.5) * width * 1.8,
          height - 0.42,
          middle + 0.78,
        ],
        [0.2, 0.13, 0.04],
        steel,
        { bevel: 0.03, ...metal },
      );
    }
    steps.repeatOnBothSides((side) => {
      steps.addBlock(
        [stage.x + side * (width + 0.06), height / 2 + 0.03, middle],
        [0.12, height / 2 + 0.1, 0.7],
        pearl,
        { top: [1, 0.72], shift: [0, -0.12], ...satin },
      );
      steps.addBlock(
        [stage.x + side * (width + 0.06), height + 0.12, middle - 0.12],
        [0.13, 0.025, 0.46],
        gold,
        metal,
      );
    });
  }
  // Everybody stands on a small lens.
  for (let index = 0; index < stagePlaceCount; index++) {
    const { x, z, height } = placeOnStage(index);
    steps.arrange({ at: [x, height, z] }, () => {
      steps.addProfile(
        [
          [0.5, 0],
          [0.46, 0.045],
          [0.36, 0.045],
        ],
        steel,
        { sides: 12, ...metal },
      );
      steps.addProfile(
        [
          [0.36, 0.03],
          [0, 0.035],
        ],
        signal,
        { sides: 12, gloss: 0.5, glow: 0.45 },
      );
    });
  }
  // The ring around it, in segments
  steps.arrange({ at: [stage.x, 0, stage.z] }, () => {
    const count = 16;
    for (let index = 0; index < count; index++) {
      const start = (index / count) * 2 * Math.PI;
      const isGold = index % 4 === 0;
      steps.addFlatArc(
        [stage.radius - 0.16, stage.radius + 0.3],
        0.04,
        0.07,
        [start + 0.025, start + (2 * Math.PI) / count - 0.025],
        isGold ? gold : pearl,
        { bevel: 0.04, ...(isGold ? metal : satin) },
      );
    }
    steps.repeatOnBothSides((side) =>
      steps.arrange({ at: [side * 4.75, 0, -1.4], heading: -side * 0.7 }, () =>
        addProjector(steps),
      ),
    );
  });
  return steps;
}

/** An arm with a lens that looks down on the stage. */
function addProjector(steps: Construction) {
  steps.addBlock([0, 0.16, 0], [0.42, 0.18, 0.5], graphite, {
    top: [0.75, 0.75],
    ...createPlating(2.5),
  });
  steps.addBlock([0, 1.3, -0.12], [0.13, 1, 0.17], pearl, {
    top: [0.75, 0.8],
    shift: [0, -0.3],
    ...createPlating(2.5),
  });
  steps.addTube(
    [
      [0.2, 0.3, -0.1],
      [0.26, 1.4, -0.4],
      [0.12, 2.35, -0.3],
    ],
    [0.045, 0.045, 0.045],
    graphite,
    satin,
  );
  steps.arrange({ at: [0, 2.45, -0.2], pitch: 0.45 }, () => {
    steps.addBlock([0, 0, 0.1], [0.22, 0.17, 0.5], pearl, {
      bevel: 0.05,
      ...createPlating(3),
    });
    steps.addBlock([0, 0.2, 0], [0.05, 0.07, 0.34], gold, metal);
    steps.arrange({ at: [0, 0, 0.6], pitch: Math.PI / 2 }, () => {
      steps.addProfile(
        [
          [0.17, -0.05],
          [0.21, 0.1],
          [0.15, 0.12],
          [0.15, 0.07],
        ],
        graphite,
        { sides: 16, ...satin },
      );
      steps.addProfile(
        [
          [0.15, 0.07],
          [0, 0.1],
        ],
        signal,
        { sides: 16, ...lit },
      );
    });
  });
}

/** Looks towards the entrance. */
export function buildDesk(): HallModel {
  const desk = new Construction(0.6);
  desk.addProfile(
    [
      [1.15, 0],
      [1.1, 0.12],
      [0.62, 0.24],
      [0.46, 0.7],
      [0.8, 0.9],
    ],
    graphite,
    { sides: 8, ...createPlating(2, 0.5) },
  );
  desk.repeatAround(
    4,
    () => {
      desk.addBlock([0, 0.42, 0.62], [0.09, 0.4, 0.2], pearl, {
        top: [1, 0.6],
        shift: [0, 0.18],
        ...satin,
      });
      desk.addBolt([0, 0.12, 0.92], 0.06, gold);
    },
    0.5,
  );
  desk.addBlock([0, 0.96, 0], [1.25, 0.1, 0.74], pearl, {
    bevel: 0.05,
    ...createPlating(2),
  });
  desk.addBlock([0, 0.88, 0.02], [1.3, 0.04, 0.78], gold, metal);
  desk.repeatOnBothSides((side) =>
    desk.arrange({ at: [side * 1.62, 0, 0.12], heading: side * -0.38 }, () => {
      desk.addBlock([0, 0.98, 0], [0.5, 0.09, 0.66], pearl, {
        bevel: 0.05,
        ...createPlating(2),
      });
      desk.addBlock([0, 0.89, 0.02], [0.54, 0.035, 0.7], gold, metal);
      desk.addBlock([side * 0.2, 0.45, -0.1], [0.12, 0.45, 0.3], graphite, {
        top: [0.8, 1.2],
        ...satin,
      });
    }),
  );
  // Keys in the middle, a little inclined
  desk.arrange({ at: [0, 1.09, -0.1], pitch: 0.12 }, () => {
    desk.addBlock([0, 0, 0], [0.8, 0.045, 0.42], graphite, satin);
    for (let row = 0; row < 3; row++) {
      for (let column = 0; column < 11; column++) {
        const isLit = (row * 7 + column * 3) % 13 === 0;
        desk.addBlock(
          [-0.68 + column * 0.136, 0.06, -0.24 + row * 0.15],
          [0.052, 0.03, 0.055],
          isLit
            ? signal
            : (row * 5 + column) % 9 === 0
              ? coral
              : (row + column * 2) % 11 === 0
                ? gold
                : porcelain,
          { bevel: 0.014, ...(isLit ? lit : satin) },
        );
      }
    }
    desk.addBlock([0, 0.055, 0.28], [0.4, 0.025, 0.06], porcelain, satin);
  });
  // A joystick on the left, because some things never get old
  desk.arrange({ at: [-1.62, 1.07, 0.12], heading: 0.38 }, () => {
    desk.addProfile(
      [
        [0.3, 0],
        [0.28, 0.07],
        [0.16, 0.12],
        [0.08, 0.2],
      ],
      graphite,
      { sides: 16, ...satin },
    );
    desk.addTube(
      [
        [0, 0.12, 0],
        [0.03, 0.34, 0.02],
        [0.07, 0.56, 0.03],
      ],
      [0.045, 0.04, 0.04],
      steel,
      metal,
    );
    desk.addBody([0.08, 0.62, 0.03], [0.13, 0.13, 0.13], coral);
    for (const x of [-0.3, 0.3]) desk.addBolt([x, 0, -0.42], 0.035, gold);
  });
  // Large buttons and levers on the right
  desk.arrange({ at: [1.62, 1.07, 0.12], heading: -0.38 }, () => {
    for (const [index, color] of [gold, teal, coral, violet].entries()) {
      const x = -0.2 + (index % 2) * 0.38;
      const z = 0.2 - Math.floor(index / 2) * 0.34;
      desk.arrange({ at: [x, 0, z] }, () => {
        desk.addProfile(
          [
            [0.15, 0],
            [0.14, 0.05],
            [0.115, 0.05],
          ],
          graphite,
          { sides: 14, ...satin },
        );
        desk.addProfile(
          [
            [0.11, 0.03],
            [0.105, 0.1],
            [0.08, 0.12],
            [0, 0.125],
          ],
          color,
          { sides: 14, ...metal },
        );
      });
    }
    for (const [index, height] of [0.1, 0.16, 0.13].entries()) {
      const x = -0.22 + index * 0.2;
      desk.addBlock([x, 0.01, -0.44], [0.05, 0.02, 0.14], graphite, satin);
      desk.addBlock([x, height, -0.46], [0.02, height, 0.02], steel, metal);
      desk.addBlock([x, height * 2, -0.46], [0.045, 0.03, 0.04], pearl);
    }
  });
  return desk;
}

/** For one of the robots, as large as a house. */
export function buildPedestal(): HallModel {
  const pedestal = new Construction(0.7);
  const sides = 8;
  pedestal.addProfile(
    [
      [3.6, 0],
      [3.6, 0.22],
      [3.25, 0.34],
      [3.25, 0.5],
      [2.75, 0.62],
      [2.65, 1.4],
      [2.95, 1.55],
      [2.95, 1.78],
      [2.7, 1.9],
      [0, 1.9],
    ],
    pearl,
    { sides, ...createPlating(1.4) },
  );
  pedestal.repeatAround(sides, () => {
    // At the corners of the eight sides
    pedestal.addBlock([0, 0.98, 2.72], [0.16, 0.46, 0.2], gold, {
      top: [0.8, 1.2],
      ...metal,
    });
    pedestal.addBolt([0, 0.22, 3.36], 0.1, graphite);
  });
  pedestal.repeatAround(
    sides,
    () => {
      pedestal.addBlock(
        [0, 0.98, 2.44],
        [0.72, 0.3, 0.12],
        graphite,
        createPlating(2.4, 0.5),
      );
      pedestal.addPlate([0, 0.98, 2.6], star, 0.06, gold, metal);
      pedestal.addBlock([0, 1.67, 2.74], [0.8, 0.035, 0.03], signal, lit);
    },
    0.5,
  );
  return pedestal;
}

const star = Array.from({ length: 10 }, (_, index) => {
  const angle = Math.PI / 2 + (index * Math.PI) / 5;
  const radius = index % 2 === 0 ? 0.24 : 0.11;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
});

/** In a pot with six sides, with many single leaves. */
export function buildTree(seed: number): HallModel {
  const random = createRandom(seed * 7919 + 13);
  const tree = new Construction(0.5);
  const accent = [violet, teal, coral, gold][seed % 4] ?? violet;
  tree.addProfile(
    [
      [0.95, 0],
      [0.95, 0.12],
      [0.85, 0.2],
      [1.22, 1.02],
      [1.36, 1.06],
      [1.36, 1.24],
      [1.16, 1.24],
      [1.12, 1.1],
      [0, 1.12],
    ],
    pearl,
    { sides: 6, ...createPlating(2) },
  );
  tree.repeatAround(6, () => {
    tree.addBlock([0, 0.62, 1.08], [0.07, 0.42, 0.08], gold, {
      shift: [0, 0.3],
      ...metal,
    });
  });
  tree.repeatAround(
    6,
    () => {
      tree.arrange({ at: [0, 0.62, 0.92], pitch: 0.4 }, () => {
        tree.addBlock([0, 0, 0], [0.34, 0.24, 0.05], graphite, satin);
        tree.addBlock([0, 0, 0.05], [0.22, 0.04, 0.03], accent, metal);
      });
    },
    0.5,
  );
  tree.addProfile(
    [
      [1.12, 1.12],
      [0.4, 1.24],
      [0, 1.24],
    ],
    0x4b3832,
    { sides: 12, ...matte },
  );
  const height = 3.2 + random() * 1.3;
  const bark = 0x7b5648;
  const bend = random() * 0.8 - 0.4;
  const fork: Place = [bend * 0.7, 1.1 + height * 0.5, bend * 0.3];
  tree.addTube(
    [[0, 1, 0], [bend * 0.1, 1 + height * 0.25, 0.08], fork],
    [0.3, 0.2, 0.17],
    bark,
    { ...matte, detail: 16 },
  );
  const crowns = 6;
  for (let index = 0; index < crowns; index++) {
    const angle = (index / (crowns - 1)) * 2 * Math.PI + random();
    const isTop = index === crowns - 1;
    const reach = isTop ? 0.2 : 0.95 + random() * 0.45;
    const end: Place = [
      fork[0] + Math.sin(angle) * reach,
      1 + height * (isTop ? 1.02 : 0.68 + random() * 0.2),
      fork[2] + Math.cos(angle) * reach,
    ];
    tree.addTube(
      [
        fork,
        [
          (fork[0] * 2 + end[0]) / 3,
          (fork[1] + end[1]) / 2,
          (fork[2] * 2 + end[2]) / 3,
        ],
        end,
      ],
      [0.13, 0.09, 0.05],
      bark,
      { ...matte, detail: 10 },
    );
    const size = 0.8 + random() * 0.3;
    const crown: Place = [size, size * 0.72, size];
    // Something dark inside, so that nobody looks through
    tree.addBody(end, [size * 0.78, size * 0.55, size * 0.78], 0x2a7a5c, matte);
    tree.addLeaves(end, crown, 190, leaves, 0.2, random);
    if (index % 2 === 0) {
      const x = end[0] + Math.sin(angle) * size * 0.8;
      const z = end[2] + Math.cos(angle) * size * 0.8;
      const y = end[1] - size * 0.75;
      tree.addBlock([x, y + 0.2, z], [0.012, 0.2, 0.012], graphite);
      tree.addBody([x, y - 0.08, z], [0.11, 0.14, 0.11], lamp, {
        glow: 0.7,
        detail: 16,
      });
      tree.addBlock([x, y + 0.06, z], [0.07, 0.03, 0.07], gold, metal);
    }
  }
  return tree;
}

/** A long box with grass and flowers. */
export function buildPlanter(seed: number): HallModel {
  const random = createRandom(seed * 104729 + 7);
  const planter = new Construction(0.5);
  planter.addBlock([0, 0.36, 0], [1.75, 0.34, 0.46], pearl, {
    top: [1.08, 1.3],
    bevel: 0.05,
    ...createPlating(2),
  });
  planter.addBlock([0, 0.05, 0], [1.6, 0.06, 0.4], graphite, satin);
  for (const [z, x] of [
    [0.6, 0],
    [-0.6, 0],
    [0, 1.92],
    [0, -1.92],
  ] as const) {
    planter.addBlock(
      [x, 0.72, z],
      z === 0 ? [0.06, 0.05, 0.66] : [1.98, 0.05, 0.06],
      gold,
      metal,
    );
  }
  for (let index = -2; index <= 2; index++) {
    planter.addBlock([index * 0.66, 0.36, 0.55], [0.2, 0.12, 0.05], graphite, {
      ...satin,
    });
    planter.addBlock(
      [index * 0.66, 0.36, 0.6],
      [0.13, 0.022, 0.02],
      signal,
      lit,
    );
  }
  planter.addBlock([0, 0.66, 0], [1.86, 0.03, 0.56], 0x4b3832, matte);
  for (let index = 0; index < 5; index++) {
    const x = -1.45 + index * 0.72;
    const size = 0.34 + random() * 0.14;
    planter.addBody(
      [x, 0.86, 0],
      [size * 0.8, size * 0.7, size * 0.7],
      0x2a7a5c,
      { ...matte, detail: 14 },
    );
    planter.addLeaves(
      [x, 0.9, 0],
      [size * 1.15, size, size],
      110,
      leaves,
      0.12,
      random,
    );
  }
  for (let index = 0; index < 14; index++) {
    const x = -1.7 + index * 0.26;
    const y = 1.2 + random() * 0.35;
    const z = random() * 0.7 - 0.3;
    const color = [coral, 0xffd46b, 0xc7b3ff, 0xffffff][index % 4] ?? coral;
    planter.addTube(
      [
        [x, 0.7, z * 0.7],
        [x + 0.04, y - 0.2, z * 0.9],
        [x, y, z],
      ],
      [0.018, 0.016, 0.014],
      0x2c8a68,
      { detail: 8 },
    );
    planter.arrange({ at: [x, y, z], pitch: 0.5 + random() * 0.4 }, () => {
      planter.repeatAround(6, () => {
        planter.addSlab(
          [
            [0, 0.02],
            [0.045, 0.09],
            [0, 0.17],
            [-0.045, 0.09],
          ].map(([petalX, petalY]) => [petalX ?? 0, petalY ?? 0]),
          0.01,
          color,
          { bevel: 0.005, ...satin },
        );
      });
      planter.addBody([0, 0.02, 0], [0.05, 0.035, 0.05], gold, { detail: 10 });
    });
  }
  return planter;
}

/** A slender mast that bends over what it lights. */
export function buildLantern(): HallModel {
  const lantern = new Construction(0.5);
  lantern.addProfile(
    [
      [0.55, 0],
      [0.55, 0.12],
      [0.42, 0.2],
      [0.3, 0.7],
      [0.2, 0.78],
    ],
    graphite,
    { sides: 6, ...createPlating(3, 0.5) },
  );
  lantern.repeatAround(6, () => lantern.addBolt([0, 0.12, 0.44], 0.05, gold));
  lantern.addBlock([0, 2.1, 0], [0.12, 1.45, 0.14], pearl, {
    top: [0.7, 0.7],
    ...createPlating(3),
  });
  lantern.addBlock([0, 1.7, 0.14], [0.03, 0.8, 0.02], signal, lit);
  lantern.addBlock([0, 1, 0], [0.18, 0.05, 0.2], gold, metal);
  lantern.addTube(
    [
      [0, 3.4, 0],
      [0, 4.3, 0.1],
      [0, 4.75, 0.6],
      [0, 4.6, 1.2],
    ],
    [0.09, 0.08, 0.065, 0.05],
    pearl,
    satin,
  );
  lantern.arrange({ at: [0, 4.45, 1.2] }, () => {
    lantern.addProfile(
      [
        [0.42, -0.1],
        [0.46, -0.03],
        [0.2, 0.14],
        [0.08, 0.24],
      ],
      graphite,
      { sides: 8, ...satin },
    );
    lantern.addProfile(
      [
        [0, -0.2],
        [0.24, -0.17],
        [0.38, -0.08],
      ],
      lamp,
      { sides: 8, glow: 0.8 },
    );
    lantern.addFlatArc([0.42, 0.5], -0.07, 0.03, fullCircle, gold, {
      bevel: 0.015,
      steps: 16,
      ...metal,
    });
  });
  lantern.addBlock([0, 3.9, -0.3], [0.03, 0.4, 0.22], orange, {
    top: [1, 0.3],
    shift: [0, -0.15],
    bevel: 0.015,
    ...satin,
  });
  return lantern;
}
