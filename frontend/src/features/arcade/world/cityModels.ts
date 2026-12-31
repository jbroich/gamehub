import type { Place } from "../../catalog/robot/shapes";
import {
  Construction,
  createRandom,
  type FlatPlace,
  type HallModel,
  type Material,
} from "./Construction";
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

/** One floor for every 1.7 meters */
const windows: Material = { covering: "WINDOWS", density: 0.6, gloss: 0.7 };

/** Where towers rise out of the clouds, from the floor of the arcade. */
export const cityFoot = -36;

/** A needle with fins and gardens in the air */
function addNeedle(tower: Construction) {
  tower.addProfile(
    [
      [6.4, 0],
      [5.2, 24],
      [4.6, 25],
      [4, 44],
    ],
    pearl,
    { sides: 16, ...windows },
  );
  tower.addProfile(
    [
      [4, 44],
      [3.2, 45],
      [2.3, 58],
      [1.7, 59],
      [0.9, 70],
      [0.3, 71],
      [0.12, 84],
      [0, 84],
    ],
    porcelain,
    { sides: 16, ...createPlating(0.5) },
  );
  tower.repeatAround(4, () =>
    tower.addBlock([0, 29, 5], [0.35, 29, 1.6], pearl, {
      top: [0.6, 0.5],
      shift: [0, -3],
      bevel: 0.12,
      ...createPlating(0.5),
    }),
  );
  for (const [height, radius] of [
    [25, 8.6],
    [44, 7],
    [58.5, 4.2],
  ] as const) {
    tower.addProfile(
      [
        [radius * 0.55, height - 1.4],
        [radius, height - 0.3],
        [radius, height + 0.3],
        [radius * 0.9, height + 0.3],
        [radius * 0.88, height + 0.1],
        [0, height + 0.1],
      ],
      pearl,
      { sides: 24, isFaceted: false, ...createPlating(0.6) },
    );
    tower.addFlatArc(
      [radius - 0.1, radius + 0.25],
      height,
      0.16,
      fullCircle,
      gold,
      { ...metal, steps: 28 },
    );
    tower.repeatAround(7, () =>
      tower.addBody(
        [0, height + 0.7, radius * 0.72],
        [0.95, 0.85, 0.8],
        leaves[0],
        { ...matte, detail: 10 },
      ),
    );
  }
}

/** Two slabs that hold each other */
function addTwins(tower: Construction) {
  tower.repeatOnBothSides((side) => {
    tower.addBlock(
      [side * 5.2, 24 + side * 3, 0],
      [2.8, 24 + side * 3, 4],
      porcelain,
      {
        top: [0.8, 0.72],
        shift: [-side * 1, 0],
        bevel: 0.3,
        ...windows,
      },
    );
    const roof = 48 + side * 6;
    tower.addBlock([side * 4.2, roof + 0.3, 0], [2.5, 0.35, 3.2], gold, metal);
    tower.addBlock([side * 4.2, roof + 1.6, -0.4], [1.3, 1.2, 1.7], pearl, {
      top: [0.7, 0.7],
      ...createPlating(0.8),
    });
    tower.addBlock([side * 4.2, roof + 5, -0.4], [0.12, 3, 0.12], steel, {
      top: [0.3, 0.3],
      ...metal,
    });
    tower.addBlock([side * 8.3, 25, 0], [0.3, 25, 1.1], pearl, {
      top: [1, 0.5],
      shift: [-side * 1.7, 0],
      ...createPlating(0.5),
    });
  });
  for (const height of [18, 30, 40]) {
    tower.addBlock([0, height, 0], [2.8, 0.9, 1.3], pearl, {
      bevel: 0.2,
      ...windows,
    });
    tower.addBlock([0, height - 1.05, 0], [3, 0.14, 1.5], gold, metal);
    tower.addBody([0, height + 1.3, 0], [2, 0.6, 1], leaves[1], {
      ...matte,
      detail: 12,
    });
  }
}

/** The town hall, of course with a head */
function addRobotTower(tower: Construction) {
  tower.addProfile(
    [
      [6, 0],
      [4.6, 18],
      [4.2, 30],
      [5, 34],
      [5, 36],
    ],
    porcelain,
    { sides: 12, ...windows },
  );
  tower.repeatAround(6, () =>
    tower.addBlock([0, 17, 5], [0.5, 17, 0.8], pearl, {
      top: [0.7, 0.6],
      shift: [0, -1],
      ...createPlating(0.5),
    }),
  );
  tower.addFlatArc([4.6, 6.2], 36.2, 0.4, fullCircle, gold, {
    ...metal,
    steps: 30,
  });
  tower.arrange({ at: [0, 44.5, 0] }, () => {
    tower.addBlock([0, 0, 0], [9.2, 7, 6.6], pearl, {
      bevel: 1.9,
      ...createPlating(0.4),
    });
    tower.addBlock([0, -0.3, 5.6], [7.4, 4.7, 1.5], graphite, {
      bevel: 1.1,
      gloss: 0.95,
    });
    tower.repeatOnBothSides((side) => {
      tower.addBlock([side * 3, 0.5, 7.15], [0.9, 1.6, 0.12], signal, {
        bevel: 0.1,
        glow: 0.8,
      });
      tower.arrange({ at: [side * 9.4, 0, 0], roll: side * -1.5708 }, () => {
        tower.addProfile(
          [
            [3.6, -0.6],
            [3.6, 0.6],
            [2.9, 1.2],
            [2.2, 1.2],
            [2, 0.7],
            [0, 0.7],
          ],
          violet,
          { sides: 24, isFaceted: false, ...createPlating(0.7) },
        );
        tower.addFlatArc([1.8, 2.3], 1.2, 0.16, fullCircle, gold, {
          ...metal,
          steps: 24,
        });
      });
      tower.addBlock([side * 5, 9.4, 0], [0.3, 3.2, 0.3], steel, {
        top: [0.4, 0.4],
        shift: [side * 1.6, 0],
        ...metal,
      });
      tower.addBody([side * 6.6, 12.9, 0], [0.8, 0.8, 0.8], coral, {
        detail: 16,
      });
    });
    for (let tooth = -2; tooth <= 2; tooth++) {
      tower.addBlock(
        [tooth * 0.95, -2.7, 7.15],
        [0.36, 0.22, 0.1],
        signal,
        lit,
      );
    }
    tower.addBlock([0, 7.2, 0], [3, 0.5, 4], gold, metal);
  });
}

/** Every floor is turned a little further than the one below. */
function addTwistedTower(tower: Construction) {
  const floors = 17;
  for (let index = 0; index < floors; index++) {
    const size = 6.2 * (1 - index * 0.026);
    tower.arrange({ at: [0, index * 3.3, 0], heading: index * 0.13 }, () => {
      tower.addBlock([0, 1.5, 0], [size, 1.35, size * 0.62], porcelain, {
        bevel: 0.25,
        ...windows,
      });
      tower.addBlock(
        [0, 3.02, 0],
        [size * 1.09, 0.16, size * 0.71],
        pearl,
        satin,
      );
      if (index % 4 === 3) {
        tower.repeatOnBothSides((side) =>
          tower.addBody(
            [side * size * 0.98, 3.6, 0],
            [0.8, 0.7, 2],
            leaves[index % leaves.length] ?? leaves[0],
            { ...matte, detail: 10 },
          ),
        );
      }
    });
  }
  tower.arrange({ at: [0, floors * 3.3, 0], heading: floors * 0.13 }, () => {
    tower.addBlock([0, 0.6, 0], [3, 0.7, 2], gold, metal);
    tower.addBlock([0, 6, 0], [0.4, 6, 0.4], steel, {
      top: [0.15, 0.15],
      ...metal,
    });
  });
}

/** Plates on a stem, like mushrooms, with domes of glass */
function addSaucers(tower: Construction) {
  tower.addProfile(
    [
      [3.4, 0],
      [2.2, 20],
      [2.2, 52],
    ],
    porcelain,
    { sides: 12, ...windows },
  );
  for (const [height, radius] of [
    [24, 10],
    [36, 7.6],
    [48, 9],
  ] as const) {
    tower.addProfile(
      [
        [2.4, height - 4],
        [radius * 0.6, height - 2.4],
        [radius, height - 0.9],
      ],
      pearl,
      { sides: 32, ...createPlating(0.5) },
    );
    tower.addProfile(
      [
        [radius, height - 0.9],
        [radius, height + 0.8],
      ],
      porcelain,
      { sides: 32, ...windows },
    );
    tower.addProfile(
      [
        [radius, height + 0.8],
        [radius * 0.94, height + 1.1],
        [radius * 0.62, height + 1.2],
      ],
      pearl,
      { sides: 32, ...createPlating(0.6) },
    );
    tower.addFlatArc(
      [radius - 0.1, radius + 0.35],
      height + 0.9,
      0.18,
      fullCircle,
      gold,
      { ...metal, steps: 32 },
    );
    tower.addBody([0, height + 1, 0], [radius * 0.6, 3, radius * 0.6], teal, {
      gloss: 1.2,
      detail: 28,
    });
    tower.repeatAround(8, () =>
      tower.addBlock(
        [0, height + 1.9, radius * 0.56],
        [0.1, 1.2, 0.14],
        pearl,
        {
          shift: [0, -radius * 0.2],
          ...satin,
        },
      ),
    );
  }
  tower.addProfile(
    [
      [0.9, 52],
      [0.5, 56],
      [0.1, 64],
    ],
    steel,
    { sides: 8, ...metal },
  );
}

const towers = [
  addNeedle,
  addTwins,
  addRobotTower,
  addTwistedTower,
  addSaucers,
] as const;
export const towerKindCount = towers.length;

/** A tower whose foot is somewhere below the clouds. */
export function buildTower(kind: number): HallModel {
  const tower = new Construction(0.6);
  towers[kind % towers.length]?.(tower);
  return tower;
}

/** A small part of the city with a park, on a hull of its own. */
export function buildDistrict(seed: number): HallModel {
  const random = createRandom(seed * 7907 + 3);
  const district = new Construction(0.5);
  district.addProfile(
    [
      [0, -9],
      [0.8, -8],
      [1.2, -5.6],
      [3.4, -4.8],
      [4, -3.2],
      [7, -2.2],
      [7.8, -1.2],
      [8.2, -0.7],
      [8.2, 0],
      [7.7, 0.12],
    ],
    porcelain,
    { sides: 32, ...createPlating(0.9) },
  );
  district.addFlatArc([8.05, 8.45], -0.35, 0.12, fullCircle, gold, {
    ...metal,
    steps: 36,
  });
  district.addProfile(
    [
      [7.7, 0.12],
      [7.5, 0.3],
      [0, 0.45],
    ],
    leaves[1],
    { sides: 32, ...matte },
  );
  district.addFlatArc([4.4, 5.1], 0.34, 0.06, fullCircle, pearl, {
    ...satin,
    steps: 32,
  });
  // Houses around a small tower
  const houseCount = 7;
  district.repeatAround(houseCount, (index) => {
    const height = 1 + random() * 1.8;
    const roof = [coral, violet, teal, gold][index % 4] ?? coral;
    district.addBlock([0, 0.4 + height, 6.2], [0.95, height, 0.72], pearl, {
      top: [0.88, 0.88],
      bevel: 0.1,
      covering: "WINDOWS",
      density: 1.1,
      gloss: 0.6,
    });
    district.addBlock(
      [0, 0.55 + height * 2, 6.2],
      [0.98, 0.12, 0.76],
      roof,
      metal,
    );
    district.addBlock(
      [0.3, 0.95 + height * 2, 6.1],
      [0.24, 0.34, 0.24],
      porcelain,
      satin,
    );
    district.addBlock(
      [-0.4, 1.3 + height * 2, 6.2],
      [0.03, 0.7, 0.03],
      steel,
      metal,
    );
  });
  district.repeatAround(
    houseCount,
    () => {
      const size = 0.7 + random() * 0.35;
      district.addTube(
        [
          [0, 0.3, 6.3],
          [0, 1.2, 6.3],
        ],
        [0.12, 0.09],
        0x7b5648,
        { ...matte, detail: 8 },
      );
      district.addBody(
        [0, 1.6, 6.3],
        [size * 0.7, size * 0.6, size * 0.7],
        leaves[2],
        { ...matte, detail: 12 },
      );
      district.addLeaves(
        [0, 1.6, 6.3],
        [size, size * 0.85, size],
        60,
        leaves,
        0.26,
        random,
      );
    },
    0.5,
  );
  const height = 7 + seed * 2.5;
  district.addProfile(
    [
      [2.4, 0.3],
      [2, height * 0.6],
      [1.5, height],
    ],
    pearl,
    { sides: 10, ...windows, density: 0.9 },
  );
  district.addProfile(
    [
      [2.6, height],
      [2.9, height + 0.4],
      [2.9, height + 0.9],
      [2.2, height + 1.2],
    ],
    porcelain,
    { sides: 20, isFaceted: false, ...createPlating(1) },
  );
  district.addBody([0, height + 1.1, 0], [2.1, 1.7, 2.1], teal, {
    gloss: 1.2,
    detail: 24,
  });
  district.addBlock([0, height + 3.6, 0], [0.08, 1.4, 0.08], gold, metal);
  // Engines below
  district.repeatAround(4, () => {
    district.addProfile(
      [
        [0.4, -3.6],
        [0.7, -3.2],
        [0.7, -2],
      ],
      graphite,
      { sides: 12, ...satin },
    );
    district.arrange({ at: [0, -2.6, 6] }, () => {
      district.addProfile(
        [
          [0.5, -1.2],
          [0.75, -0.8],
          [0.75, 0.5],
          [0.4, 0.9],
        ],
        pearl,
        { sides: 14, isFaceted: false, ...createPlating(1.6) },
      );
      district.addProfile(
        [
          [0, -1.3],
          [0.5, -1.15],
        ],
        signal,
        { sides: 14, ...lit },
      );
    });
  });
  return district;
}

/** Around the platform, for the train */
export const railRadius = 50;

export function buildRail(): HallModel {
  const rail = new Construction(0.5);
  rail.addFlatArc(
    [railRadius - 0.7, railRadius + 0.7],
    -0.4,
    0.3,
    fullCircle,
    pearl,
    {
      steps: 120,
      bevel: 0.14,
      ...createPlating(0.6),
    },
  );
  rail.addFlatArc(
    [railRadius - 0.28, railRadius + 0.28],
    0.02,
    0.14,
    fullCircle,
    graphite,
    {
      steps: 120,
      ...satin,
    },
  );
  for (const radius of [railRadius - 0.74, railRadius + 0.74]) {
    rail.addFlatArc(
      [radius - 0.05, radius + 0.05],
      -0.4,
      0.07,
      fullCircle,
      gold,
      {
        steps: 120,
        bevel: 0.02,
        ...metal,
      },
    );
  }
  rail.repeatAround(14, (index) => {
    rail.addBlock([0, -17, railRadius], [0.7, 16, 0.9], porcelain, {
      top: [0.6, 0.55],
      bevel: 0.16,
      ...createPlating(0.5),
    });
    rail.addBlock([0, -1.5, railRadius], [0.55, 0.9, 1.1], graphite, {
      top: [1, 1.4],
      ...satin,
    });
    rail.addBlock(
      [0, -2.8, railRadius + 0.6],
      [0.12, 0.6, 0.06],
      index % 2 ? orange : signal,
      lit,
    );
  });
  return rail;
}

/** One wagon, which drives to the right of its picture. */
export function buildWagon(isFirst: boolean): HallModel {
  const wagon = new Construction(0.6);
  const outline: FlatPlace[] = [
    [-1, 0.3],
    [-1.15, 0.9],
    [-1, 1.75],
    [-0.6, 2.15],
    [0.6, 2.15],
    [1, 1.75],
    [1.15, 0.9],
    [1, 0.3],
  ];
  const addSection = (x: number, size: number, lift: number): Place[] =>
    outline.map(([z, y]) => [x, lift + y * size, z * size]);
  const nose = [
    addSection(2.7, 1, 0),
    addSection(3.7, 0.86, 0.06),
    addSection(4.5, 0.6, 0.14),
    addSection(4.95, 0.3, 0.24),
  ];
  wagon.addShell(
    [
      addSection(-2.8, 0.94, 0.03),
      addSection(-2.6, 1, 0),
      ...(isFirst
        ? nose
        : [addSection(2.6, 1, 0), addSection(2.8, 0.94, 0.03)]),
    ],
    pearl,
    { ...createPlating(1), gloss: 0.9 },
  );
  wagon.repeatOnBothSides((side) => {
    wagon.addBlock([0, 1.32, side * 1.07], [2.4, 0.3, 0.05], graphite, {
      bevel: 0.04,
      gloss: 1.1,
    });
    for (let window = -3; window <= 3; window++) {
      wagon.addBlock(
        [window * 0.68, 1.32, side * 1.115],
        [0.27, 0.2, 0.02],
        lamp,
        { glow: 0.4, gloss: 1 },
      );
    }
    wagon.addBlock([0, 0.75, side * 1.14], [2.5, 0.06, 0.03], violet, metal);
    wagon.addBlock([0, 0.62, side * 1.12], [2.5, 0.03, 0.03], gold, metal);
  });
  wagon.addBlock([0, 0.2, 0], [2.4, 0.16, 0.6], graphite, satin);
  for (const x of [-1.4, 0.4]) {
    wagon.addBlock([x, 2.25, 0], [0.7, 0.13, 0.4], porcelain, {
      top: [0.9, 0.8],
      ...createPlating(2),
    });
  }
  if (isFirst) {
    wagon.addBlock([3.75, 1.5, 0], [0.55, 0.28, 0.66], graphite, {
      top: [0.4, 0.7],
      shift: [-0.35, 0],
      gloss: 1.2,
    });
    wagon.repeatOnBothSides((side) =>
      wagon.addBlock([4.5, 0.75, side * 0.4], [0.12, 0.05, 0.12], lamp, {
        glow: 0.9,
      }),
    );
  }
  return wagon;
}

/** A small taxi that flies to the right of its picture. */
export function buildShuttle(seed: number): HallModel {
  const color = [coral, violet, gold, teal][seed % 4] ?? coral;
  const shuttle = new Construction(0.6);
  const section = (x: number, width: number, bottom: number, top: number) =>
    (
      [
        [-0.7, bottom],
        [-1, bottom + (top - bottom) * 0.4],
        [-0.7, top],
        [0.7, top],
        [1, bottom + (top - bottom) * 0.4],
        [0.7, bottom],
      ] as const
    ).map(([z, y]): Place => [x, y, z * width]);
  shuttle.addShell(
    [
      section(-2.2, 0.6, -0.1, 0.4),
      section(-1.7, 0.95, -0.35, 0.6),
      section(0.6, 1, -0.4, 0.55),
      section(1.8, 0.75, -0.3, 0.25),
      section(2.5, 0.35, -0.15, 0.02),
    ],
    pearl,
    { ...createPlating(1.6), gloss: 0.9 },
  );
  shuttle.addShell(
    [
      section(-1.4, 0.55, 0.5, 0.75),
      section(-0.5, 0.72, 0.5, 1.15),
      section(0.5, 0.7, 0.5, 1.05),
      section(1.4, 0.45, 0.3, 0.4),
    ],
    graphite,
    { gloss: 1.2 },
  );
  shuttle.repeatOnBothSides((side) => {
    shuttle.addBlock([0, 0, side * 1.02], [1.7, 0.09, 0.05], color, metal);
    shuttle.addBlock([-0.7, 0.05, side * 1.6], [0.7, 0.07, 0.7], pearl, {
      top: [0.8, 0.95],
      ...createPlating(2),
    });
    shuttle.arrange({ at: [-0.8, 0.05, side * 2.4], roll: Math.PI / 2 }, () => {
      shuttle.addProfile(
        [
          [0.3, -0.9],
          [0.42, -0.7],
          [0.42, 0.5],
          [0.3, 0.9],
        ],
        color,
        { sides: 14, isFaceted: false, ...createPlating(2.4) },
      );
      shuttle.addProfile(
        [
          [0.3, 0.88],
          [0, 0.8],
        ],
        signal,
        { sides: 14, ...lit },
      );
    });
    shuttle.addBlock([-1.9, 0.85, side * 0.62], [0.4, 0.55, 0.05], color, {
      top: [0.5, 0.8],
      shift: [-0.45, side * 0.2],
      ...satin,
    });
  });
  return shuttle;
}

/** Friendly and slow, with a face at the front. It flies to the right of its picture. */
export function buildAirship(): HallModel {
  const airship = new Construction(0.8);
  airship.arrange({ roll: -Math.PI / 2 }, () => {
    airship.addProfile(
      [
        [0, -9.4],
        [1.6, -8.4],
        [3, -5.6],
        [3.7, -1.6],
        [3.8, 2],
        [3.3, 5.6],
        [2.5, 7.6],
        [1.5, 8.8],
        [0, 9.3],
      ],
      pearl,
      { sides: 28, ...createPlating(0.7) },
    );
    airship.repeatAround(8, () =>
      airship.addTube(
        [
          [0, -8.4, 1.62],
          [0, -5.6, 3.04],
          [0, -1.6, 3.74],
          [0, 2, 3.84],
          [0, 5.6, 3.34],
        ],
        [0.08, 0.1, 0.1, 0.1, 0.08],
        violet,
        satin,
      ),
    );
    for (const [height, radius] of [
      [-5.6, 3.06],
      [5.5, 3.36],
    ] as const) {
      airship.addFlatArc(
        [radius - 0.05, radius + 0.14],
        height,
        0.22,
        fullCircle,
        gold,
        { ...metal, steps: 32 },
      );
    }
  });
  airship.repeatOnBothSides((side) => {
    airship.addBody([8, 0.8, side * 1.3], [0.55, 0.62, 0.36], graphite);
    airship.addBody([8.35, 0.9, side * 1.4], [0.25, 0.32, 0.18], signal, lit);
    airship.addBlock([-7.6, 0, side * 2.6], [1.5, 0.12, 1.7], violet, {
      top: [0.7, 0.9],
      ...createPlating(1.2),
    });
    airship.addBlock([-7.6, side * 2.6, 0], [1.5, 1.7, 0.12], violet, {
      top: [0.7, 0.9],
      shift: [-0.5, 0],
      ...createPlating(1.2),
    });
    airship.arrange({ at: [-1.5, -3.4, side * 2.6], roll: Math.PI / 2 }, () =>
      airship.addProfile(
        [
          [0.35, -1],
          [0.55, -0.6],
          [0.55, 0.7],
          [0.3, 1.1],
        ],
        graphite,
        { sides: 14, ...satin },
      ),
    );
  });
  airship.addBlock([0.8, -4.5, 0], [2.8, 0.75, 1], pearl, {
    top: [1.12, 1.1],
    bevel: 0.2,
    ...createPlating(1.4),
  });
  airship.repeatOnBothSides((side) => {
    for (let window = -3; window <= 3; window++) {
      airship.addBlock(
        [0.8 + window * 0.72, -4.35, side * 1.05],
        [0.26, 0.25, 0.04],
        lamp,
        { glow: 0.45, gloss: 1 },
      );
    }
  });
  airship.addBlock([0.8, -5.3, 0], [2.4, 0.08, 0.8], gold, metal);
  return airship;
}
