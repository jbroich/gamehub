import type { Place } from "../../catalog/robot/shapes";
import { Construction, type HallModel } from "./Construction";
import {
  coral,
  createPlating,
  gold,
  graphite,
  lit,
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

export const portalMiddle = 2.45;
export const portalRadius = 1.85;

const fullCircle = [0, 2 * Math.PI] as const;
const segmentCount = 8;

/** @param index so that they do not all have the same color */
const pickAccent = (index: number) =>
  [orange, teal, violet, coral, gold, teal][index % 6] ?? orange;

/** A gate that looks towards the entrance. */
export function buildPortal(index: number): HallModel {
  const accent = pickAccent(index);
  const portal = new Construction(0.5);
  portal.arrange({ at: [0, portalMiddle, 0] }, () => {
    portal.addArc([1.83, 1.97], 0.3, fullCircle, gold, {
      bevel: 0.04,
      ...metal,
    });
    portal.addArc([1.95, 2.55], 0.24, fullCircle, graphite, satin);
    const step = (2 * Math.PI) / segmentCount;
    for (let segment = 0; segment < segmentCount; segment++) {
      const angles = [
        segment * step + 0.1,
        (segment + 1) * step - 0.1,
      ] as const;
      portal.addArc([2.06, 2.66], 0.42, angles, pearl, {
        bevel: 0.1,
        ...createPlating(2),
      });
      // A strip of color in every shell
      portal.addArc(
        [2.3, 2.4],
        0.445,
        [angles[0] + 0.08, angles[1] - 0.08],
        accent,
        { bevel: 0.02, ...metal },
      );
      portal.arrange({ roll: -segment * step }, () => addClamp(portal, accent));
    }
  });
  addSteps(portal, accent);
  portal.repeatOnBothSides((side) => addGenerator(portal, side, accent));
  return portal;
}

/** Holds two shells together. */
function addClamp(portal: Construction, accent: number) {
  portal.addBlock([0, 2.36, 0], [0.17, 0.42, 0.5], graphite, {
    bevel: 0.05,
    ...createPlating(3, 0.5),
  });
  portal.addBlock([0, 2.62, 0.08], [0.11, 0.16, 0.5], accent, {
    top: [0.7, 0.85],
    ...satin,
  });
  portal.addBlock([0, 2.24, 0.51], [0.06, 0.1, 0.03], signal, lit);
  for (const height of [2.06, 2.42]) {
    portal.arrange({ at: [0, height, 0.5], pitch: Math.PI / 2 }, () =>
      portal.addBolt([0, 0, 0], 0.045, gold),
    );
  }
}

/** Something to walk up to it */
function addSteps(portal: Construction, accent: number) {
  portal.addBlock([0, 0.07, 0.75], [2.75, 0.1, 2.15], graphite, {
    top: [0.96, 0.94],
    ...createPlating(1.4, 0.5),
  });
  portal.addBlock([0, 0.24, 0.45], [2.45, 0.1, 1.65], pearl, {
    top: [0.96, 0.92],
    ...createPlating(1.6),
  });
  for (let stripe = -4; stripe <= 4; stripe++) {
    portal.addBlock(
      [stripe * 0.32, 0.35, 1.15],
      [0.1, 0.02, 0.62],
      stripe % 2 ? steel : porcelain,
      { bevel: 0.015, ...metal },
    );
  }
  portal.repeatOnBothSides((side) => {
    portal.addBlock([side * 1.78, 0.37, 0.95], [0.05, 0.03, 0.95], signal, lit);
    portal.addBlock([side * 2.05, 0.38, 0.9], [0.13, 0.06, 1.05], accent, {
      top: [0.7, 0.95],
      ...satin,
    });
    for (const z of [-0.6, 0.8, 2.4]) {
      portal.addBolt([side * 2.55, 0.16, z], 0.08, gold);
    }
  });
  // Feet of the ring
  portal.repeatOnBothSides((side) =>
    portal.addBlock([side * 1.75, 0.6, -0.05], [0.5, 0.5, 0.62], graphite, {
      top: [0.5, 0.8],
      shift: [side * 0.24, 0],
      ...createPlating(2, 0.5),
    }),
  );
}

/** A machine with coils, a small screen and hoses that lead to the ring */
function addGenerator(portal: Construction, side: -1 | 1, accent: number) {
  portal.arrange({ at: [side * 3.1, 0, -0.35] }, () => {
    portal.addBlock([0, 0.22, 0], [0.5, 0.24, 0.55], graphite, {
      top: [0.9, 0.9],
      ...createPlating(2.4, 0.5),
    });
    portal.addProfile(
      [
        [0.36, 0.44],
        [0.36, 1.7],
        [0.28, 1.84],
        [0.12, 1.9],
        [0.1, 2.1],
        [0, 2.12],
      ],
      pearl,
      { sides: 16, ...createPlating(2.6) },
    );
    for (let coil = 0; coil < 5; coil++) {
      portal.addFlatArc(
        [0.34, 0.47],
        0.7 + coil * 0.17,
        0.045,
        fullCircle,
        coil === 2 ? accent : steel,
        { bevel: 0.02, steps: 16, ...metal },
      );
    }
    portal.addBody([0, 2.18, 0], [0.09, 0.11, 0.09], signal, {
      ...lit,
      detail: 14,
    });
    portal.arrange({ at: [0, 0.62, 0.5], pitch: -0.35 }, () => {
      portal.addBlock([0, 0, 0], [0.26, 0.17, 0.05], graphite, satin);
      portal.addBlock([0, 0.02, 0.05], [0.2, 0.1, 0.012], 0x1d5f86, {
        gloss: 0.9,
        glow: 0.35,
      });
      for (const [bar, height] of [0.05, 0.08, 0.04, 0.07].entries()) {
        portal.addBlock(
          [-0.13 + bar * 0.085, height - 0.05, 0.065],
          [0.022, height, 0.006],
          signal,
          { bevel: 0.004, ...lit },
        );
      }
    });
  });
  for (const [height, start] of [
    [1.5, 3.4],
    [1.05, 2.7],
  ] as const) {
    const hose: Place[] = [
      [side * 3, height, -0.5],
      [side * 2.75, height + 0.35, -0.75],
      [side * 2.35, start, -0.3],
    ];
    portal.addTube(hose, [0.075, 0.075, 0.075], graphite, {
      detail: 12,
      ...satin,
    });
  }
}

/** Three parts of a ring that turn slowly around the gate. */
export function buildPortalRing(index: number): HallModel {
  const ring = new Construction(0.5);
  ring.arrange({ at: [0, portalMiddle, 0] }, () => {
    for (let part = 0; part < 3; part++) {
      const start = (part / 3) * 2 * Math.PI;
      ring.addArc([2.84, 2.96], 0.09, [start, start + 1.35], porcelain, {
        bevel: 0.03,
        ...metal,
      });
      ring.addArc(
        [2.88, 3.03],
        0.05,
        [start + 0.3, start + 0.8],
        pickAccent(index),
        { bevel: 0.02, ...satin },
      );
      ring.arrange({ roll: -start - 1.35 }, () => {
        ring.addBlock([0, 2.9, 0], [0.12, 0.12, 0.15], gold, metal);
        ring.addBlock([0.13, 2.9, 0], [0.03, 0.06, 0.07], signal, lit);
      });
    }
  });
  return ring;
}
