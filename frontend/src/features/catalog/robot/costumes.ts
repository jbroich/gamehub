import type { Look } from "../../../api/hub";
import type { Place, Sculpture } from "./shapes";

type RobotPicture = Extract<NonNullable<Look["picture"]>, `PICTURE_${string}`>;

interface Colors {
  shell: number;
  joints: number;
  accents: number;
  light: number;
  screen: number;
  /** Otherwise the same as the light. */
  bolt?: number;
}

interface Costume {
  colors: Colors;
  /** Adds the face and everything that only this robot has. */
  addParts: (sculpture: Sculpture, colors: Colors) => void;
}

type Outline = readonly (readonly [number, number])[];

const eyeDistance = 0.316;
/** In front of the screen */
const faceDepth = 0.838;
const ink = 0x17122e;
const shine = 0xfffbf4;
const gold = 0xffc23d;
const paleGold = 0xffe884;

const mirror = (outline: Outline): Outline =>
  outline.map(([x, y]) => [-x, y] as const).reverse();

const scale = (outline: Outline, factor: number): Outline =>
  outline.map(([x, y]) => [x * factor, y * factor] as const);

/** @param points how many, with a valley between each two */
function createStar(points: number, radius: number, valley: number): Outline {
  return Array.from({ length: points * 2 }, (_, index) => {
    const angle = Math.PI / 2 + (index * Math.PI) / points;
    const distance = index % 2 === 0 ? radius : valley;
    return [Math.cos(angle) * distance, Math.sin(angle) * distance] as const;
  });
}

const createDiamond = (width: number, height: number): Outline => [
  [0, height],
  [-width, 0],
  [0, -height],
  [width, 0],
];

/** Shines a little on its own, because gold in the shadow looks like olives. */
const golden = { glow: 0.22, gloss: 1.3 };

const heart: Outline = Array.from({ length: 28 }, (_, index) => {
  const angle = (index / 28) * 2 * Math.PI;
  return [
    -0.0108 * 16 * Math.sin(angle) ** 3,
    0.0108 *
      (13 * Math.cos(angle) -
        5 * Math.cos(2 * angle) -
        2 * Math.cos(3 * angle) -
        Math.cos(4 * angle)),
  ] as const;
});

/** The right one, higher on the outside. */
const angryEye: Outline = [
  [0.2, 0.1],
  [-0.17, 0],
  [-0.09, -0.1],
  [0.13, -0.075],
];

/** The right one, pointed like the eye of a cat. */
const catEye: Outline = Array.from({ length: 20 }, (_, index) => {
  const angle = (index / 20) * 2 * Math.PI;
  const x = Math.cos(angle) * 0.21;
  const y = Math.sin(angle) * Math.abs(Math.sin(angle)) ** 0.5 * 0.125;
  return [x * 0.87 - y * 0.5, y * 0.87 + x * 0.5] as const;
});

function addRoundEye(sculpture: Sculpture, side: number, light: number) {
  const eye = side * eyeDistance;
  sculpture.addBody([eye, 0.016, 0.831], [0.077, 0.148, 0.037], light, {
    roundness: 0.7,
    glow: 0.88,
  });
  sculpture.addBody([eye - 0.008, 0.03, 0.862], [0.049, 0.112, 0.012], shine, {
    roundness: 0.7,
    glow: 0.52,
    detail: 16,
  });
}

/** @param outline of the right eye, the left one is its mirror image */
function addEyes(sculpture: Sculpture, outline: Outline, color: number) {
  for (const side of [-1, 1]) {
    const turned = side > 0 ? outline : mirror(outline);
    const eye = side * eyeDistance;
    sculpture.addPlate([eye, 0.016, faceDepth], turned, 0.034, color, {
      glow: 0.88,
    });
    sculpture.addPlate(
      [eye, 0.03, faceDepth + 0.026],
      scale(turned, 0.5),
      0.014,
      shine,
      { glow: 0.5 },
    );
  }
}

function addSmile(sculpture: Sculpture, light: number, width = 0.124) {
  const curve = (x: number): [number, number] => [x, -0.247 + 3 * x * x];
  const step = width / 4;
  for (let part = 0; part < 8; part++) {
    const start = part * step - width;
    sculpture.addLine(
      curve(start),
      curve(start + step),
      0.833,
      0.017,
      light,
      1,
    );
  }
}

/** Two short lines on each cheek. */
function addWhiskers(sculpture: Sculpture, light: number) {
  for (const side of [-1, 1]) {
    for (const height of [-0.19, -0.26]) {
      sculpture.addLine(
        [side * 0.36, height],
        [side * 0.53, height + 0.035],
        0.822,
        0.013,
        light,
        0.9,
      );
    }
  }
}

/** Something that lies on the head like a second skin. */
function addCap(
  sculpture: Sculpture,
  color: number,
  part: readonly [number, number],
  offset = 0.03,
) {
  sculpture.addBody(
    [0, 0.014, 0.01],
    [0.944 + offset, 0.72 + offset, 0.8 + offset],
    color,
    { roundness: 0.73, detail: 54, part },
  );
}

export const classicCostume: Costume = {
  colors: {
    shell: 0xe5e7fc,
    joints: 0x211c42,
    accents: 0x7854ec,
    light: 0x88ecff,
    screen: 0x0d0e25,
  },
  addParts(sculpture, { light }) {
    for (const side of [-1, 1]) addRoundEye(sculpture, side, light);
    addSmile(sculpture, light);
  },
};

/** One for every robot of the workshop, so a new one does not compile without. */
export const costumes: Record<RobotPicture, Costume> = {
  PICTURE_PIRATE: {
    colors: {
      shell: 0xf0e2d0,
      joints: 0x2a2036,
      accents: 0xf55a30,
      light: 0xff8a3c,
      screen: 0x110d20,
    },
    addParts(sculpture, { accents, light }) {
      const hat = 0x2d2542;
      addRoundEye(sculpture, 1, light);
      addSmile(sculpture, light);
      // The patch and its strap
      sculpture.addTube(
        [
          [-0.8, 0.17, 0.62],
          [-0.55, 0.13, 0.82],
          [-0.3, 0.12, 0.862],
          [0, 0.27, 0.84],
          [0.2, 0.42, 0.76],
        ],
        [0.026, 0.026],
        0x4a3b5e,
      );
      sculpture.addPlate(
        [-eyeDistance, 0, 0.875],
        [
          [0.18, 0.15],
          [-0.18, 0.15],
          [-0.19, 0.02],
          [-0.09, -0.17],
          [0.07, -0.18],
          [0.18, -0.04],
        ],
        0.04,
        0x4a3b5e,
      );
      // Low where the hat is folded, with a point on each side
      sculpture.addWall(
        0.44,
        (angle) =>
          0.83 +
          0.27 * Math.abs(Math.cos(angle)) ** 3 +
          0.19 * Math.abs(Math.sin(angle)) ** 8,
        [0.97, 0.84],
        hat,
        { flare: 0.22, trim: { color: accents, thickness: 0.032 } },
      );
      sculpture.addTurned(
        [
          [0.94, 0.5],
          [0.82, 0.72],
          [0.62, 0.95],
          [0, 1.02],
        ],
        hat,
      );
      const skull = 0xffeed2;
      sculpture.addPlate(
        [0, 0.83, 0.955],
        [
          [0.13, 0.13],
          [-0.13, 0.13],
          [-0.17, 0.05],
          [-0.15, -0.04],
          [-0.08, -0.07],
          [-0.07, -0.15],
          [0.07, -0.15],
          [0.08, -0.07],
          [0.15, -0.04],
          [0.17, 0.05],
        ],
        0.03,
        skull,
        { glow: 0.2 },
      );
      for (const side of [-1, 1]) {
        sculpture.addBody(
          [side * 0.068, 0.845, 0.985],
          [0.038, 0.034, 0.02],
          hat,
          { detail: 14 },
        );
      }
    },
  },
  PICTURE_ASTRONAUT: {
    colors: {
      shell: 0xf8fbff,
      joints: 0x1c2c4e,
      accents: 0x12c4cc,
      light: 0x8cfbff,
      screen: 0x0a1226,
    },
    addParts(sculpture, { accents, light, shell }) {
      for (const side of [-1, 1]) addRoundEye(sculpture, side, light);
      addSmile(sculpture, light, 0.17);
      // A helmet that is open in the front, because glass would hide the face
      const rim: Place[] = Array.from({ length: 25 }, (_, index) => {
        const angle = (index / 24) * 2 * Math.PI;
        return [Math.sin(angle) * 1.12, 0.09 + Math.cos(angle) * 1.1, 0.08];
      });
      sculpture.addTube(rim, [0.062, 0.062], shell);
      const inner = rim.map(([x, y]): Place => [x * 0.955, y * 0.955, 0.12]);
      sculpture.addTube(inner, [0.022, 0.022], accents, { glow: 0.4 });
      for (const [size, depth, color] of [
        [1.03, 1.06, 0x1d3f63],
        [1.1, 1.14, 0xdfeaf8],
      ] as const) {
        sculpture.addDome([0, 0.09, 0.08], [size, size, depth], color);
      }
      // A small aerial
      sculpture.addTube(
        [
          [0.78, 0.86, -0.05],
          [0.86, 1.13, -0.05],
        ],
        [0.022, 0.018],
        accents,
      );
      sculpture.addBody([0.87, 1.16, -0.05], [0.05, 0.05, 0.05], light, {
        glow: 0.7,
        detail: 14,
      });
    },
  },
  PICTURE_DETECTIVE: {
    colors: {
      shell: 0xe0ae78,
      joints: 0x33203c,
      accents: 0xf0b03a,
      light: 0x66f0ff,
      screen: 0x0f0c20,
    },
    addParts(sculpture, { accents, light }) {
      const felt = 0xa9683c;
      addRoundEye(sculpture, -1, light);
      addSmile(sculpture, light);
      // The magnifying glass
      const glass = [eyeDistance + 0.02, 0.02, 0.93] as const;
      sculpture.addBody(
        [glass[0], glass[1], 0.9],
        [0.22, 0.22, 0.03],
        0x1c3c60,
        {
          gloss: 1.5,
        },
      );
      sculpture.addBody([glass[0], glass[1], 0.94], [0.1, 0.12, 0.02], light, {
        glow: 0.9,
        detail: 18,
      });
      sculpture.addHoop(glass, [0.235, 0.235], 0.034, accents);
      sculpture.addTube(
        [
          [glass[0] + 0.17, -0.16, 0.93],
          [glass[0] + 0.36, -0.44, 0.96],
        ],
        [0.036, 0.045],
        accents,
      );
      // Turned up at the sides, down in the front
      const bend = ([x, y, z]: Place): Place => [
        x,
        y + 0.11 * x * x - 0.07 * z * z,
        z,
      ];
      sculpture.addTurned(
        [
          [0.7, 0.5],
          [1.0, 0.48],
          [1.22, 0.5],
          [1.24, 0.53],
          [1.0, 0.55],
          [0.7, 0.58],
        ],
        felt,
        { bend, detail: 52 },
      );
      sculpture.addTurned(
        [
          [0.86, 0.5],
          [0.85, 0.62],
          [0.83, 0.72],
        ],
        0x3a2230,
        { bend },
      );
      sculpture.addTurned(
        [
          [0.82, 0.68],
          [0.79, 0.86],
          [0.72, 1.06],
          [0.58, 1.17],
          [0.3, 1.17],
          [0, 1.14],
        ],
        felt,
        {
          // Pinched in the front, with a dent along the top
          bend: ([x, y, z]) => [
            x * (1 - 0.24 * Math.max(0, z) * Math.max(0, y - 0.6)),
            y -
              0.13 *
                Math.max(0, 1 - (x / 0.26) ** 2) *
                Math.max(0, y - 0.95) *
                5,
            z,
          ],
        },
      );
    },
  },
  PICTURE_IN_LOVE: {
    colors: {
      shell: 0xffe3ef,
      joints: 0x3a1436,
      accents: 0xf43c8c,
      light: 0xff74bf,
      screen: 0x160a20,
    },
    addParts(sculpture, { accents, light, shell }) {
      addEyes(sculpture, heart, light);
      addSmile(sculpture, light);
      addWhiskers(sculpture, light);
      for (const side of [-1, 1]) {
        sculpture.addTube(
          [
            [side * 0.52, 0.42, 0],
            [side * 0.66, 0.78, 0],
            [side * 0.83, 1.22, 0],
          ],
          [0.34, 0.24, 0],
          shell,
          { flatness: 0.5, detail: 20 },
        );
        sculpture.addTube(
          [
            [side * 0.57, 0.56, 0.1],
            [side * 0.665, 0.8, 0.07],
            [side * 0.79, 1.1, 0.02],
          ],
          [0.21, 0.155, 0],
          accents,
          { flatness: 0.52, detail: 20 },
        );
      }
      sculpture.addPlate([0, 0.61, 0.58], scale(heart, 0.85), 0.05, accents, {
        lean: 0.75,
      });
    },
  },
  PICTURE_NINJA: {
    colors: {
      shell: 0x4a4668,
      joints: 0x1b1730,
      accents: 0xea2145,
      light: 0xff5248,
      screen: 0x0e0b1c,
    },
    addParts(sculpture, { accents, light }) {
      addEyes(sculpture, angryEye, light);
      const mask = 0x4a4470;
      sculpture.addBody([0, 0.0, 0.05], [0.93, 0.68, 0.835], mask, {
        roundness: 0.73,
        detail: 54,
        part: [0, 0.43],
      });
      addCap(sculpture, accents, [0.63, 0.76], 0.045);
      // The emblem on the headband
      sculpture.addPlate([0, 0.44, 0.8], createDiamond(0.13, 0.11), 0.03, ink, {
        lean: 0.4,
      });
      // Knot and ends of the headband
      sculpture.addBody([0.62, 0.47, -0.6], [0.13, 0.12, 0.12], accents);
      sculpture.addTube(
        [
          [0.62, 0.48, -0.62],
          [0.86, 0.72, -0.66],
          [0.98, 0.98, -0.6],
          [1.18, 1.18, -0.6],
        ],
        [0.05, 0.16, 0.14, 0],
        accents,
        { flatness: 0.24 },
      );
      sculpture.addTube(
        [
          [0.62, 0.46, -0.64],
          [0.92, 0.56, -0.74],
          [1.12, 0.68, -0.72],
          [1.22, 0.72, -0.74],
        ],
        [0.05, 0.13, 0.12, 0],
        0xb81637,
        { flatness: 0.24 },
      );
    },
  },
  PICTURE_VIKING: {
    colors: {
      shell: 0xbcc5e4,
      joints: 0x2a2340,
      accents: 0xf5a93a,
      light: 0x74dcff,
      screen: 0x0d0e22,
    },
    addParts(sculpture, { accents, light }) {
      const steel = 0x98a5cc;
      addEyes(sculpture, angryEye, light);
      addCap(sculpture, steel, [0.72, 1], 0.05);
      addCap(sculpture, accents, [0.7, 0.76], 0.07);
      // Over the top from the front to the back
      sculpture.addTube(
        [
          [0, 0.32, 0.86],
          [0, 0.56, 0.78],
          [0, 0.76, 0.45],
          [0, 0.8, 0],
          [0, 0.76, -0.45],
          [0, 0.52, -0.78],
        ],
        [0.05, 0.12, 0.09, 0.09, 0.09, 0.1],
        accents,
        { flatness: 0.55 },
      );
      for (const side of [-1, 1]) {
        sculpture.addBody([side * 0.78, 0.6, 0], [0.17, 0.2, 0.2], accents, {
          tilt: side * -0.8,
        });
        sculpture.addTube(
          [
            [side * 0.78, 0.6, 0],
            [side * 1.04, 0.72, 0],
            [side * 1.2, 0.93, 0],
            [side * 1.2, 1.24, 0],
          ],
          [0.17, 0.16, 0.11, 0],
          0xffe6b4,
          { detail: 18 },
        );
      }
      const beard = 0xc4562c;
      sculpture.addBody([0, -0.33, 0.73], [0.5, 0.17, 0.18], beard, {
        roundness: 0.8,
      });
      for (const [place, length] of [
        [-0.36, 0.2],
        [-0.19, 0.31],
        [0.19, 0.31],
        [0.36, 0.2],
        [0, 0.4],
      ] as const) {
        sculpture.addTube(
          [
            [place, -0.3, 0.72],
            [place * 0.9, -0.36, 0.85],
            [place * 0.62, -0.38 - length, 0.8],
          ],
          [0.12, 0.165, 0],
          place === 0 ? 0xdd6c36 : beard,
          { flatness: 0.6 },
        );
      }
    },
  },
  PICTURE_ALIEN: {
    colors: {
      shell: 0x9c94d8,
      joints: 0x231d44,
      accents: 0x8bea3a,
      light: 0xb6ff62,
      screen: 0x0b0e1c,
    },
    addParts(sculpture, { accents, light }) {
      for (const side of [-1, 1]) {
        const eye = side * eyeDistance;
        sculpture.addPlate(
          [eye, 0.03, faceDepth],
          side > 0 ? catEye : mirror(catEye),
          0.034,
          light,
          { glow: 0.85 },
        );
        sculpture.addPlate(
          [eye, 0.03, faceDepth + 0.03],
          createDiamond(0.03, 0.11),
          0.012,
          ink,
        );
        // Aerials
        sculpture.addTube(
          [
            [side * 0.4, 0.6, 0.05],
            [side * 0.52, 0.86, 0.05],
            [side * 0.68, 1.1, 0.05],
          ],
          [0.07, 0.036, 0.03],
          accents,
        );
        sculpture.addBody([side * 0.7, 1.14, 0.05], [0.1, 0.1, 0.1], light, {
          glow: 0.55,
          detail: 20,
        });
        // Pointed ears
        sculpture.addTube(
          [
            [side * 1.0, 0.2, -0.02],
            [side * 1.12, 0.55, -0.05],
            [side * 1.27, 0.98, -0.1],
          ],
          [0.2, 0.16, 0],
          accents,
          { flatness: 0.6 },
        );
        // Brows
        sculpture.addTube(
          [
            [side * 0.06, 0.5, 0.74],
            [side * 0.36, 0.6, 0.66],
            [side * 0.7, 0.56, 0.5],
          ],
          [0.05, 0.13, 0.03],
          accents,
          { flatness: 0.6 },
        );
      }
      addWhiskers(sculpture, light);
    },
  },
  PICTURE_WIZARD: {
    colors: {
      shell: 0xa084ee,
      joints: 0x271a4c,
      accents: 0xffc83f,
      light: 0xc3a6ff,
      screen: 0x0e0b22,
    },
    addParts(sculpture, { accents, light }) {
      const cloth = 0x6a3fd0;
      addEyes(sculpture, createStar(4, 0.2, 0.068), light);
      addSmile(sculpture, light);
      const bend = ([x, y, z]: Place): Place => [
        x,
        y + 0.06 * Math.sin(x * 2.4) - 0.05 * z * z,
        z,
      ];
      sculpture.addTurned(
        [
          [0.7, 0.52],
          [1.0, 0.49],
          [1.17, 0.48],
          [1.19, 0.51],
          [1.0, 0.56],
          [0.7, 0.62],
        ],
        cloth,
        { bend, detail: 52 },
      );
      sculpture.addTurned(
        [
          [0.86, 0.53],
          [0.82, 0.62],
          [0.78, 0.7],
        ],
        accents,
        { bend },
      );
      // The tip hangs down to the side.
      sculpture.addTube(
        [
          [0, 0.6, 0],
          [0, 0.8, 0],
          [0.05, 0.92, 0],
          [0.2, 1.02, 0],
          [0.46, 1.07, 0],
          [0.76, 0.98, 0],
        ],
        [0.73, 0.62, 0.46, 0.27, 0.13, 0],
        cloth,
        { flatness: 0.88, detail: 40 },
      );
      sculpture.addPlate(
        [-0.02, 0.87, 0.56],
        createStar(5, 0.15, 0.068),
        0.035,
        paleGold,
        { lean: 0.65, glow: 0.4 },
      );
    },
  },
  PICTURE_ROCKSTAR: {
    colors: {
      shell: 0x9189bd,
      joints: 0x241b40,
      accents: 0xff2ba0,
      light: 0x4df0ff,
      screen: 0x0d0a1e,
    },
    addParts(sculpture, { accents, light }) {
      const frame = 0x5d2488;
      for (const side of [-1, 1]) {
        const lens: Outline = [
          [0.27, 0.15],
          [-0.24, 0.15],
          [-0.18, -0.12],
          [-0.06, -0.17],
          [0.16, -0.15],
        ];
        const turned = side > 0 ? lens : mirror(lens);
        sculpture.addPlate([side * 0.33, 0.03, 0.88], turned, 0.045, frame);
        sculpture.addPlate(
          [side * 0.33, 0.03, 0.905],
          scale(turned, 0.8),
          0.034,
          0xb83bc4,
          { gloss: 1.6, glow: 0.15 },
        );
        sculpture.addLine(
          [side * 0.33 - 0.17, 0.115],
          [side * 0.33 + 0.17, 0.115],
          0.94,
          0.014,
          light,
          1,
        );
        // Along the head to the headphones
        sculpture.addTube(
          [
            [side * 0.57, 0.13, 0.87],
            [side * 0.82, 0.14, 0.62],
            [side * 0.97, 0.14, 0.2],
          ],
          [0.035, 0.035],
          frame,
        );
      }
      sculpture.addLine([-0.1, 0.13], [0.1, 0.13], 0.89, 0.034, frame);
      addSmile(sculpture, light);
      // The mohawk
      for (const [place, height] of [
        [0.5, 0.3],
        [0.3, 0.42],
        [0.06, 0.49],
        [-0.2, 0.46],
        [-0.44, 0.38],
        [-0.64, 0.26],
      ] as const) {
        const root = 0.74 - 0.42 * place * place;
        sculpture.addTube(
          [
            [0, root - 0.16, place],
            [0, root + height * 0.35, place * 1.08],
            [0, root + height, place * 1.3 - 0.07],
          ],
          [0.15, 0.13, 0],
          accents,
          { flatness: 1.25 },
        );
      }
    },
  },
  PICTURE_KING: {
    colors: {
      shell: 0xf3efff,
      joints: 0x2b2148,
      accents: 0xf6ac2c,
      light: 0xffe66c,
      screen: 0x0e0c22,
    },
    addParts(sculpture, { light }) {
      addEyes(
        sculpture,
        [
          [0.13, 0.13],
          [-0.03, 0.12],
          [-0.13, 0.03],
          [-0.1, -0.12],
          [0.05, -0.15],
          [0.13, -0.06],
        ],
        light,
      );
      addSmile(sculpture, light);
      const points = 8;
      /** 1 at a point of the crown, 0 in the middle between two */
      const findPeak = (angle: number) =>
        Math.abs(
          1 - ((2 * ((((angle * points) / (2 * Math.PI)) % 1) + 1)) % 1),
        );
      const peak = 1.14;
      const valley = 0.82;
      const width = 0.76;
      const depth = 0.68;
      const flare = 0.24;
      sculpture.addWall(
        0.52,
        (angle) => valley + (peak - valley) * findPeak(angle),
        [width, depth],
        gold,
        {
          ...golden,
          flare,
          detail: points * 8,
          trim: { color: paleGold, thickness: 0.02 },
        },
      );
      // The velvet inside
      sculpture.addTurned(
        [
          [0.76, 0.6],
          [0.7, 0.78],
          [0.42, 0.92],
          [0, 0.95],
        ],
        0xc01f4c,
        { gloss: 0.4 },
      );
      sculpture.addTurned(
        [
          [0.79, 0.52],
          [0.815, 0.57],
          [0.79, 0.63],
        ],
        paleGold,
        { ...golden, depth: depth / width },
      );
      for (let point = 0; point < points; point++) {
        const angle = (point / points) * 2 * Math.PI;
        const spread = 1 + flare * (peak - 0.52);
        sculpture.addBody(
          [
            Math.sin(angle) * width * spread,
            peak + 0.03,
            Math.cos(angle) * depth * spread,
          ],
          [0.055, 0.055, 0.055],
          paleGold,
          { ...golden, detail: 14 },
        );
        sculpture.addPlate(
          [
            Math.sin(angle) * width * 1.075,
            0.8,
            Math.cos(angle) * depth * 1.075,
          ],
          createDiamond(0.075, 0.105),
          0.04,
          point % 2 === 0 ? 0xf2315f : 0x37c9f0,
          { turn: angle, lean: -0.15, gloss: 1.6, glow: 0.2 },
        );
      }
    },
  },
  PICTURE_GOLDEN: {
    colors: {
      shell: 0xffb52e,
      joints: 0x4c2410,
      accents: 0xffcb2e,
      light: 0xfff07c,
      screen: 0x170d14,
      bolt: 0xb4561a,
    },
    addParts(sculpture, { accents, light }) {
      addEyes(sculpture, angryEye, light);
      addSmile(sculpture, light);
      addCap(sculpture, 0xf59a22, [0.7, 0.78], 0.045);
      // The jewel on the forehead, a diamond in a diamond
      for (const [factor, color, z] of [
        [1, accents, 0.6],
        [0.62, 0x8c3f12, 0.635],
        [0.4, shine, 0.665],
      ] as const) {
        sculpture.addPlate(
          [0, 0.7, z],
          createDiamond(0.3 * factor, 0.4 * factor),
          0.06,
          color,
          { lean: 0.5, glow: factor === 0.4 ? 0.6 : 0.22 },
        );
      }
      for (const side of [-1, 1]) {
        // Wings on the headphones
        for (const [height, reach, back] of [
          [1.2, 1.24, 0],
          [0.88, 1.33, -0.16],
          [0.6, 1.36, -0.3],
        ] as const) {
          sculpture.addTube(
            [
              [side * 1.02, 0.16, back],
              [side * 1.1, 0.16 + (height - 0.16) * 0.5, back],
              [side * reach, height, back * 1.2],
            ],
            [0.17, 0.13, 0],
            accents,
            { ...golden, flatness: 0.55 },
          );
        }
      }
    },
  },
};

export function isRobotPicture(
  picture: Look["picture"],
): picture is RobotPicture {
  return picture !== undefined && Object.hasOwn(costumes, picture);
}
