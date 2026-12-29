/** A corner of the surface, with everything that decides about its color. */
export interface Vertex {
  x: number;
  y: number;
  z: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  red: number;
  green: number;
  blue: number;
  gloss: number;
  /** 0 is only lit from outside, 1 shines on its own. */
  glow: number;
}

export type Triangle = readonly [Vertex, Vertex, Vertex];

export interface RobotModel {
  vertices: Vertex[];
  triangles: Triangle[];
}

const fullTurn = 2 * Math.PI;

const shell = 0xe5e7fc;
const joints = 0x211c42;
const accents = 0x7854ec;
const light = 0x88ecff;
const screen = 0x0d0e25;
const pupils = 0xfffbf4;

/** Position and normal at a place of a surface, both from 0 to 1. */
type Surface = (
  alongWidth: number,
  alongHeight: number,
) => readonly [
  x: number,
  y: number,
  z: number,
  normalX: number,
  normalY: number,
  normalZ: number,
];

interface Finish {
  gloss?: number;
  glow?: number;
}

/** Keeps the sign, because a coordinate can be negative. */
const raise = (base: number, exponent: number) =>
  Math.sign(base) * Math.abs(base) ** exponent;

/** Builds the robot out of round shapes, looking towards the player. */
export function buildRobot(): RobotModel {
  const vertices: Vertex[] = [];
  const triangles: Triangle[] = [];

  function addSurface(
    columns: number,
    rows: number,
    surface: Surface,
    color: number,
    { gloss = 1, glow = 0 }: Finish,
  ) {
    let previousRow: Vertex[] = [];
    for (let row = 0; row <= rows; row++) {
      const currentRow: Vertex[] = [];
      for (let column = 0; column <= columns; column++) {
        const [x, y, z, normalX, normalY, normalZ] = surface(
          column / columns,
          row / rows,
        );
        const vertex: Vertex = {
          x,
          y,
          z,
          normalX,
          normalY,
          normalZ,
          red: color >> 16,
          green: (color >> 8) & 255,
          blue: color & 255,
          gloss,
          glow,
        };
        const left = currentRow[column - 1];
        const above = previousRow[column];
        const aboveLeft = previousRow[column - 1];
        if (left && above && aboveLeft) {
          triangles.push([aboveLeft, above, vertex], [aboveLeft, vertex, left]);
        }
        currentRow.push(vertex);
        vertices.push(vertex);
      }
      previousRow = currentRow;
    }
  }

  /** @param roundness 1 is an ellipsoid, less is more like a box */
  function addBody(
    [centerX, centerY, centerZ]: [number, number, number],
    [width, height, depth]: [number, number, number],
    color: number,
    {
      roundness = 0.97,
      tilt = 0,
      detail = 26,
      ...finish
    }: Finish & { roundness?: number; tilt?: number; detail?: number } = {},
  ) {
    const cosine = Math.cos(tilt);
    const sine = Math.sin(tilt);
    addSurface(
      detail,
      Math.ceil(detail * 0.65),
      (alongWidth, alongHeight) => {
        const latitude = (alongHeight - 0.5) * Math.PI;
        const longitude = alongWidth * fullTurn;
        const directionX = Math.cos(latitude) * Math.sin(longitude);
        const directionY = Math.sin(latitude);
        const directionZ = Math.cos(latitude) * Math.cos(longitude);
        const x = raise(directionX, roundness) * width;
        const y = raise(directionY, roundness) * height;
        const normalX = raise(directionX, 2 - roundness) / width;
        const normalY = raise(directionY, 2 - roundness) / height;
        const normalZ = raise(directionZ, 2 - roundness) / depth;
        const length = Math.hypot(normalX, normalY, normalZ);
        return [
          centerX + cosine * x - sine * y,
          centerY + cosine * y + sine * x,
          centerZ + depth * raise(directionZ, roundness),
          (cosine * normalX - sine * normalY) / length,
          (cosine * normalY + sine * normalX) / length,
          normalZ / length,
        ];
      },
      color,
      finish,
    );
  }

  function addRing(
    centerY: number,
    width: number,
    depth: number,
    thickness: number,
    color: number,
  ) {
    addSurface(
      52,
      10,
      (alongWidth, alongHeight) => {
        const around = alongWidth * fullTurn;
        const across = alongHeight * fullTurn;
        const normalX = Math.sin(around) * Math.cos(across);
        const normalY = Math.sin(across);
        const normalZ = Math.cos(around) * Math.cos(across);
        return [
          width * Math.sin(around) + thickness * normalX,
          centerY + thickness * normalY,
          depth * Math.cos(around) + thickness * normalZ,
          normalX,
          normalY,
          normalZ,
        ];
      },
      color,
      { gloss: 1.15 },
    );
  }

  function addLine(
    [startX, startY]: [number, number],
    [endX, endY]: [number, number],
    z: number,
    thickness: number,
    glow: number,
  ) {
    addBody(
      [(startX + endX) / 2, (startY + endY) / 2, z],
      [
        Math.hypot(startX - endX, startY - endY) / 2 + thickness,
        thickness,
        thickness,
      ],
      light,
      {
        roundness: 0.72,
        tilt: Math.atan2(endY - startY, endX - startX),
        detail: 14,
        glow,
      },
    );
  }

  // Neck, chest and belt
  addBody([0, -0.56, 0], [0.32, 0.24, 0.29], joints, { roundness: 0.6 });
  addBody([0, -0.91, 0], [0.425, 0.395, 0.36], shell, { roundness: 0.74 });
  addBody([0, -0.72, 0], [0.41, 0.13, 0.35], joints, { roundness: 0.66 });
  addRing(-0.736, 0.395, 0.339, 0.022, accents);

  // The bolt on the chest
  addBody([0, -0.99, 0.336], [0.16, 0.135, 0.039], accents, {
    roundness: 0.48,
  });
  addLine([0.03, -0.909], [-0.041, -0.997], 0.39, 0.018, 0.84);
  addLine([-0.04, -0.997], [0.033, -0.997], 0.39, 0.017, 0.84);
  addLine([0.031, -0.997], [-0.02, -1.068], 0.39, 0.018, 0.84);

  // It floats on light.
  addBody([0, -1.264, 0], [0.226, 0.06, 0.215], joints, { roundness: 0.66 });
  addBody([0, -1.294, 0], [0.17, 0.04, 0.16], light, {
    roundness: 0.74,
    glow: 0.75,
  });

  for (const side of [-1, 1]) {
    const arm = side * 0.53;
    const tilt = side * 0.39;
    addBody([arm, -0.9, 0], [0.145, 0.286, 0.196], shell, {
      roundness: 0.77,
      tilt,
    });
    addBody([arm + side * 0.045, -0.99, 0], [0.14, 0.044, 0.185], accents, {
      roundness: 0.76,
      tilt,
    });
    addBody([arm + side * 0.097, -1.115, 0], [0.126, 0.118, 0.145], joints, {
      roundness: 0.8,
    });
  }

  // Head, with the screen that is its face
  addBody([0, 0.018, -0.133], [0.908, 0.731, 0.671], accents, {
    roundness: 0.73,
    detail: 54,
  });
  addBody([0, 0.014, 0.006], [0.944, 0.701, 0.71], shell, {
    roundness: 0.73,
    gloss: 0.84,
    detail: 54,
  });
  addBody([0, -0.038, 0.278], [0.828, 0.573, 0.514], joints, {
    roundness: 0.68,
    detail: 52,
  });
  addBody([0, -0.039, 0.331], [0.793, 0.534, 0.514], screen, {
    roundness: 0.72,
    gloss: 0.54,
    detail: 56,
  });

  for (const side of [-1, 1]) {
    // Headphones, from the head outwards
    addBody([side * 0.929, -0.025, -0.03], [0.187, 0.412, 0.395], joints, {
      roundness: 0.67,
    });
    addBody([side * 1.022, -0.022, -0.022], [0.156, 0.378, 0.359], accents, {
      roundness: 0.7,
    });
    addBody([side * 1.136, -0.022, -0.022], [0.069, 0.285, 0.271], light, {
      roundness: 0.87,
      glow: 0.25,
    });
    addBody([side * 1.172, -0.022, -0.022], [0.055, 0.23, 0.218], joints, {
      roundness: 0.86,
    });
    addBody([side * 1.217, -0.022, -0.022], [0.03, 0.146, 0.14], accents, {
      roundness: 0.95,
    });
    for (const position of [-1, 0, 1]) {
      addBody(
        [side * 1.247, -0.015, position * 0.06],
        [0.011, 0.073 - Math.abs(position) * 0.026, 0.012],
        light,
        { roundness: 0.72, glow: 0.8, detail: 10 },
      );
    }

    const eye = side * 0.316;
    addBody([eye, 0.016, 0.831], [0.077, 0.148, 0.037], light, {
      roundness: 0.7,
      glow: 0.88,
    });
    addBody([eye - 0.008, 0.03, 0.862], [0.049, 0.112, 0.012], pupils, {
      roundness: 0.7,
      glow: 0.52,
      detail: 16,
    });
  }

  const smile = (x: number): [number, number] => [x, -0.247 + 3 * x * x];
  for (let part = 0; part < 8; part++) {
    const start = part * 0.031 - 0.124;
    addLine(smile(start), smile(start + 0.031), 0.833, 0.017, 1);
  }

  return { vertices, triangles };
}
