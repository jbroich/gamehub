import type { Place } from "../../catalog/robot/shapes";
import { Construction, type FlatPlace, type HallModel } from "./Construction";
import { monitor, placeOnMonitor } from "./hall";
import {
  coral,
  createPlating,
  gold,
  graphite,
  lit,
  metal,
  pearl,
  porcelain,
  satin,
  signal,
  steel,
  violet,
} from "./materials";

/**
 * Next to the monitor, which is curved.
 *
 * @param upwards in meters from its lower edge
 * @param forwards out of the picture
 */
function placeNextToMonitor(
  alongWidth: number,
  upwards: number,
  forwards: number,
): Place {
  const [x, y, z] = placeOnMonitor(alongWidth, upwards / monitor.height);
  const angle = ((alongWidth - 0.5) * monitor.width) / monitor.curveRadius;
  return [x - Math.sin(angle) * forwards, y, z + Math.cos(angle) * forwards];
}

/** What the monitor hangs in: a machine with shells, loudspeakers and wings. */
export function buildMonitorFrame(): HallModel {
  const frame = new Construction(0.5);
  addShells(frame);
  addBack(frame);
  frame.repeatOnBothSides((side) => {
    addTower(frame, side);
    addFoot(frame, side);
  });
  addCrown(frame);
  addBase(frame);
  return frame;
}

/** Above and below the picture */
function addShells(frame: Construction) {
  /** @param section how far away from the picture, and how far in front of it */
  const addBeam = (
    isTop: boolean,
    [from, to]: FlatPlace,
    section: readonly FlatPlace[],
    color: number,
    material: Parameters<typeof frame.addShell>[2],
  ) => {
    const steps = Math.max(2, Math.round((to - from) * 28));
    frame.addShell(
      Array.from({ length: steps + 1 }, (_, step) =>
        section.map(([outwards, forwards]) =>
          placeNextToMonitor(
            from + (step / steps) * (to - from),
            isTop ? monitor.height + outwards : -outwards,
            forwards,
          ),
        ),
      ),
      color,
      material,
    );
  };
  const inner: FlatPlace[] = [
    [-0.12, -0.2],
    [-0.12, 0.14],
    [0, 0.26],
    [0.3, 0.26],
    [0.3, -0.2],
  ];
  const core: FlatPlace[] = [
    [0.2, -0.6],
    [0.2, 0.3],
    [1.2, 0.2],
    [1.2, -0.6],
  ];
  const shell: FlatPlace[] = [
    [0.24, 0.1],
    [0.3, 0.52],
    [0.46, 0.66],
    [0.86, 0.6],
    [1.3, 0.22],
    [1.42, -0.1],
    [1.42, -0.7],
    [1.2, -0.8],
  ];
  for (const isTop of [true, false]) {
    addBeam(isTop, [-0.02, 1.02], inner, graphite, satin);
    addBeam(isTop, [-0.02, 1.02], core, graphite, satin);
    const count = 7;
    for (let index = 0; index < count; index++) {
      const from = index / count + 0.006;
      const to = (index + 1) / count - 0.006;
      addBeam(isTop, [from, to], shell, pearl, createPlating(1.1));
      // Between two shells
      const [x, y, z] = placeNextToMonitor(
        (index + 1) / count,
        isTop ? monitor.height + 0.72 : -0.72,
        0.5,
      );
      if (index < count - 1) {
        frame.addBlock([x, y, z], [0.14, 0.4, 0.2], gold, metal);
        frame.addBlock([x, y, z + 0.2], [0.05, 0.2, 0.03], signal, lit);
      }
      if (index % 2 === 0) {
        addBeam(
          isTop,
          [from + 0.025, to - 0.025],
          [
            [0.56, 0.6],
            [0.56, 0.71],
            [0.72, 0.68],
            [0.72, 0.58],
          ],
          violet,
          satin,
        );
      } else {
        // Vents
        for (let vent = 0; vent < 7; vent++) {
          const [ventX, ventY, ventZ] = placeNextToMonitor(
            from + 0.03 + vent * 0.0135,
            isTop ? monitor.height + 0.66 : -0.66,
            0.64,
          );
          frame.addBlock([ventX, ventY, ventZ], [0.07, 0.15, 0.04], graphite, {
            bevel: 0.02,
            ...satin,
          });
        }
      }
    }
  }
}

/** In one piece, because gaps would shine through */
function addBack(frame: Construction) {
  const steps = 18;
  frame.addShell(
    Array.from({ length: steps + 1 }, (_, step) =>
      (
        [
          [-0.7, -0.5],
          [9.1, -0.5],
          [8.7, -1.5],
          [-0.3, -1.5],
        ] as const
      ).map(([upwards, forwards]) =>
        placeNextToMonitor(-0.03 + (step / steps) * 1.06, upwards, forwards),
      ),
    ),
    steel,
    createPlating(0.9, 0.5),
  );
}

/** Loudspeakers at the side, with wings behind them */
function addTower(frame: Construction, side: -1 | 1) {
  const [x, , z] = placeOnMonitor(0.5 + side * 0.6, 0.5);
  frame.arrange({ at: [x, 0, z + 0.4], heading: -side * 0.42 }, () => {
    frame.addBlock([0, 8.3, -0.5], [1.5, 5.4, 0.7], graphite, {
      bevel: 0.14,
      ...createPlating(1, 0.5),
    });
    for (const [height, halfHeight] of [
      [5, 1.55],
      [8.35, 1.55],
      [11.5, 1.35],
    ] as const) {
      frame.addBlock([0, height, -0.2], [1.62, halfHeight, 0.62], pearl, {
        bevel: 0.16,
        ...createPlating(1.2),
      });
      addLoudspeaker(frame, height, halfHeight * 0.8);
      frame.repeatOnBothSides((edge) => {
        for (const corner of [-1, 1]) {
          frame.arrange(
            {
              at: [edge * 1.36, height + corner * (halfHeight - 0.26), 0.42],
              pitch: Math.PI / 2,
            },
            () => frame.addBolt([0, 0, 0], 0.1, gold),
          );
        }
      });
    }
    for (const height of [6.68, 10.02]) {
      frame.addBlock([0, height, -0.1], [1.66, 0.07, 0.62], gold, metal);
    }
    frame.addBlock([side * 1.72, 8.3, -0.1], [0.06, 4.4, 0.05], signal, lit);
    // Wings like the ears of the robots, one behind the other
    for (const [index, color] of [violet, porcelain, gold].entries()) {
      frame.arrange(
        {
          at: [side * (1.5 + index * 0.25), 11.2 - index * 1.7, -0.9],
          roll: -side * (0.42 + index * 0.2),
        },
        () =>
          frame.addSlab(
            [
              [-0.55, -1.2],
              [0.55, -1.2],
              [0.62, 1.1],
              [0.1 * side, 4.3 - index * 0.8],
              [-0.62, 1.1],
            ],
            0.16,
            color,
            {
              bevel: 0.08,
              ...(index === 2 ? metal : createPlating(1.3)),
            },
          ),
      );
    }
    // Cables from box to box
    for (const [index, reach] of [0.35, 0.6].entries()) {
      frame.addTube(
        [
          [-side * 1.5, 3.7 + index * 0.4, -0.3],
          [-side * (1.8 + reach), 5, -0.7],
          [-side * (1.7 + reach), 7.4, -0.8],
          [-side * 1.5, 9 + index * 0.5, -0.5],
        ],
        [0.09, 0.09, 0.09, 0.09],
        index ? coral : graphite,
        satin,
      );
    }
  });
}

function addLoudspeaker(frame: Construction, height: number, size: number) {
  frame.arrange({ at: [0, height, 0.42], pitch: Math.PI / 2 }, () => {
    frame.addProfile(
      [
        [size, -0.1],
        [size, 0.08],
        [size * 0.93, 0.16],
        [size * 0.84, 0.16],
        [size * 0.8, 0.04],
      ],
      steel,
      { sides: 28, ...metal },
    );
    // The rubber, the cone with its grooves, and the cap
    frame.addProfile(
      [
        [size * 0.8, 0.05],
        [size * 0.75, 0.12],
        [size * 0.68, 0.04],
        [size * 0.52, -0.04],
        [size * 0.5, -0.02],
        [size * 0.36, -0.1],
        [size * 0.28, -0.12],
      ],
      graphite,
      { sides: 28, ...satin },
    );
    frame.addProfile(
      [
        [size * 0.28, -0.12],
        [size * 0.27, 0],
        [size * 0.18, 0.07],
        [0, 0.1],
      ],
      gold,
      { sides: 20, ...metal },
    );
    frame.repeatAround(8, () =>
      frame.addBolt([0, 0.15, size * 0.885], size * 0.04, graphite),
    );
  });
}

/** On top: antennas like those of the robots, and a dish */
function addCrown(frame: Construction) {
  const z = monitor.z - 0.2;
  const top = monitor.bottom + monitor.height + 1.4;
  frame.addBlock([0, top + 0.3, z], [2.6, 0.45, 0.6], pearl, {
    top: [0.72, 0.8],
    bevel: 0.1,
    ...createPlating(1.6),
  });
  frame.addBlock([0, top + 0.3, z + 0.56], [1.3, 0.12, 0.08], graphite, satin);
  for (let light = -3; light <= 3; light++) {
    frame.addBlock(
      [light * 0.32, top + 0.3, z + 0.65],
      [0.1, 0.055, 0.02],
      light % 2 ? gold : signal,
      lit,
    );
  }
  frame.repeatOnBothSides((side) => {
    frame.arrange(
      { at: [side * 1.5, top + 0.7, z], roll: -side * 0.42 },
      () => {
        frame.addBlock([0, 0.2, 0], [0.24, 0.24, 0.24], graphite, satin);
        frame.addBlock([0, 1.6, 0], [0.09, 1.3, 0.11], pearl, {
          top: [0.6, 0.6],
          ...satin,
        });
        for (const height of [0.9, 1.5, 2.1]) {
          frame.addBlock(
            [0, height, 0],
            [0.3 - height * 0.08, 0.03, 0.05],
            gold,
          );
        }
        frame.addProfile(
          [
            [0.05, 2.8],
            [0.24, 3],
            [0.24, 3.2],
            [0.05, 3.42],
          ],
          coral,
          { sides: 8, ...metal },
        );
      },
    );
    frame.arrange(
      { at: [side * 4.6, top - 0.2, z + 0.8], heading: side * 0.5 },
      () => addDish(frame, side),
    );
  });
}

function addDish(frame: Construction, side: -1 | 1) {
  frame.addBlock([0, 0.4, 0], [0.14, 0.5, 0.14], graphite, satin);
  frame.arrange({ at: [0, 1.05, 0], pitch: 0.95, roll: side * 0.2 }, () => {
    frame.addProfile(
      [
        [0, -0.05],
        [0.4, 0],
        [0.75, 0.16],
        [0.95, 0.36],
        // And back down on the inside
        [0.93, 0.37],
        [0.73, 0.19],
        [0.39, 0.03],
        [0, -0.02],
      ],
      pearl,
      { sides: 20, ...createPlating(2.4) },
    );
    frame.addFlatArc([0.92, 1], 0.36, 0.03, [0, 2 * Math.PI], gold, {
      bevel: 0.012,
      steps: 20,
      ...metal,
    });
    frame.addBlock([0, 0.4, 0], [0.025, 0.42, 0.025], steel, metal);
    frame.addBody([0, 0.85, 0], [0.09, 0.09, 0.09], signal, lit);
  });
}

/** It stands on two strong legs with pistons. */
function addFoot(frame: Construction, side: -1 | 1) {
  const z = monitor.z;
  frame.addBlock([side * 4.7, 2.2, z - 0.4], [0.62, 1.7, 0.62], pearl, {
    top: [0.75, 0.8],
    shift: [-side * 1.1, -0.4],
    bevel: 0.1,
    ...createPlating(1.4),
  });
  frame.addTube(
    [
      [side * 5.4, 0.6, z + 0.4],
      [side * 4.8, 1.9, z + 0.2],
      [side * 4.2, 3.2, z],
    ],
    [0.15, 0.15, 0.1],
    steel,
    metal,
  );
  frame.addTube(
    [
      [side * 5.4, 0.6, z + 0.4],
      [side * 5.1, 1.25, z + 0.3],
      [side * 4.8, 1.9, z + 0.2],
    ],
    [0.24, 0.24, 0.24],
    graphite,
    satin,
  );
  frame.addBlock([side * 5, 0.24, z + 0.1], [1.35, 0.26, 1.4], graphite, {
    top: [0.86, 0.86],
    bevel: 0.08,
    ...createPlating(1.6, 0.5),
  });
  frame.addBlock([side * 5, 0.52, z + 0.1], [0.95, 0.07, 1], gold, metal);
  for (const x of [-1, 1]) {
    for (const forwards of [-1, 1]) {
      frame.addBolt(
        [side * 5 + x * 1.02, 0.5, z + 0.1 + forwards * 1.05],
        0.12,
        steel,
      );
    }
  }
}

/** The machine in the middle, with tanks */
function addBase(frame: Construction) {
  const z = monitor.z - 0.6;
  frame.addBlock([0, 1.3, z], [2.5, 1.35, 0.85], porcelain, {
    top: [0.82, 0.8],
    bevel: 0.12,
    ...createPlating(1.3),
  });
  for (let index = -3; index <= 3; index++) {
    frame.addBlock([index * 0.44, 1.35, z + 0.82], [0.13, 0.7, 0.1], graphite, {
      shift: [0, -0.12],
      ...satin,
    });
  }
  frame.addBlock([0, 0.42, z + 0.92], [1.7, 0.06, 0.04], signal, lit);
  frame.repeatOnBothSides((side) => {
    frame.arrange({ at: [side * 2.95, 0, z + 0.1] }, () => {
      frame.addProfile(
        [
          [0.42, 0],
          [0.42, 1.5],
          [0.3, 1.72],
          [0.1, 1.8],
          [0.1, 2.3],
        ],
        violet,
        { sides: 18, ...createPlating(2) },
      );
      for (const height of [0.3, 0.75, 1.2]) {
        frame.addFlatArc([0.4, 0.49], height, 0.05, [0, 2 * Math.PI], gold, {
          bevel: 0.02,
          steps: 18,
          ...metal,
        });
      }
    });
  });
}
