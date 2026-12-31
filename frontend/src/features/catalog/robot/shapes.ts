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

/** To the right of the robot's picture, up, and towards the player. */
export type Place = readonly [x: number, y: number, z: number];

type FlatPlace = readonly [x: number, y: number];

export interface Finish {
  gloss?: number;
  glow?: number;
}

/** A place of a surface with its normal, both coordinates from 0 to 1. */
type Surface = (
  alongWidth: number,
  alongHeight: number,
) => readonly [place: Place, normal: Place];

const fullTurn = 2 * Math.PI;

/** Keeps the sign, because a coordinate can be negative. */
const raise = (base: number, exponent: number) =>
  Math.sign(base) * Math.abs(base) ** exponent;

function shorten([x, y, z]: Place): Place {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

const subtract = (a: Place, b: Place): Place => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];

/** Stands upright on both, like the third axis on the first two. */
const cross = (a: Place, b: Place): Place => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** A smooth curve through all numbers, at a position from 0 to 1. */
function interpolate(numbers: readonly number[], position: number): number {
  const last = numbers.length - 1;
  const index = Math.min(last - 1, Math.floor(position * last));
  const rest = position * last - index;
  const read = (place: number) =>
    numbers[Math.max(0, Math.min(last, place))] ?? 0;
  const before = read(index - 1);
  const start = read(index);
  const end = read(index + 1);
  const after = read(index + 2);
  return (
    start +
    0.5 *
      rest *
      (end -
        before +
        rest *
          (2 * before -
            5 * start +
            4 * end -
            after +
            rest * (3 * (start - end) + after - before)))
  );
}

/** Finds out the normal of a surface from the places next to it. */
function withNormal(
  find: (alongWidth: number, alongHeight: number) => Place,
): Surface {
  const step = 0.002;
  return (alongWidth, alongHeight) => {
    // A little away from the ends, where a surface may run into one point.
    const height = Math.max(2 * step, Math.min(1 - 2 * step, alongHeight));
    const across = subtract(
      find(alongWidth + step, height),
      find(alongWidth - step, height),
    );
    const upwards = subtract(
      find(alongWidth, height + step),
      find(alongWidth, height - step),
    );
    return [find(alongWidth, alongHeight), shorten(cross(across, upwards))];
  };
}

/** Collects the shapes that a robot consists of. */
export class Sculpture implements RobotModel {
  readonly vertices: Vertex[] = [];
  readonly triangles: Triangle[] = [];

  /** @param fineness how many corners round shapes have, compared to a robot that fills the screen */
  constructor(private readonly fineness = 1) {}

  private addVertex(
    [x, y, z]: Place,
    [normalX, normalY, normalZ]: Place,
    color: number,
    { gloss = 1, glow = 0 }: Finish,
  ): Vertex {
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
    this.vertices.push(vertex);
    return vertex;
  }

  private addSurface(
    wantedColumns: number,
    wantedRows: number,
    surface: Surface,
    color: number,
    finish: Finish,
  ) {
    const columns = Math.max(6, Math.round(wantedColumns * this.fineness));
    const rows = Math.max(3, Math.round(wantedRows * this.fineness));
    let previousRow: Vertex[] = [];
    for (let row = 0; row <= rows; row++) {
      const currentRow: Vertex[] = [];
      for (let column = 0; column <= columns; column++) {
        const vertex = this.addVertex(
          ...surface(column / columns, row / rows),
          color,
          finish,
        );
        const left = currentRow[column - 1];
        const above = previousRow[column];
        const aboveLeft = previousRow[column - 1];
        if (left && above && aboveLeft) {
          this.triangles.push(
            [aboveLeft, above, vertex],
            [aboveLeft, vertex, left],
          );
        }
        currentRow.push(vertex);
      }
      previousRow = currentRow;
    }
  }

  /**
   * @param roundness 1 is an ellipsoid, less is more like a box
   * @param part from the lowest to the highest place, 0 to 1 is all of it
   */
  addBody(
    [centerX, centerY, centerZ]: Place,
    [width, height, depth]: Place,
    color: number,
    {
      roundness = 0.97,
      tilt = 0,
      detail = 26,
      part: [lowest, highest] = [0, 1],
      ...finish
    }: Finish & {
      roundness?: number;
      tilt?: number;
      detail?: number;
      part?: readonly [number, number];
    } = {},
  ) {
    const cosine = Math.cos(tilt);
    const sine = Math.sin(tilt);
    this.addSurface(
      detail,
      Math.ceil(detail * 0.65 * (highest - lowest)),
      (alongWidth, alongHeight) => {
        const latitude =
          (lowest + alongHeight * (highest - lowest) - 0.5) * Math.PI;
        const longitude = alongWidth * fullTurn;
        const directionX = Math.cos(latitude) * Math.sin(longitude);
        const directionY = Math.sin(latitude);
        const directionZ = Math.cos(latitude) * Math.cos(longitude);
        const x = raise(directionX, roundness) * width;
        const y = raise(directionY, roundness) * height;
        const normalX = raise(directionX, 2 - roundness) / width;
        const normalY = raise(directionY, 2 - roundness) / height;
        return [
          [
            centerX + cosine * x - sine * y,
            centerY + cosine * y + sine * x,
            centerZ + depth * raise(directionZ, roundness),
          ],
          shorten([
            cosine * normalX - sine * normalY,
            cosine * normalY + sine * normalX,
            raise(directionZ, 2 - roundness) / depth,
          ]),
        ];
      },
      color,
      finish,
    );
  }

  /** Lies around the robot like a belt. */
  addRing(
    centerY: number,
    width: number,
    depth: number,
    thickness: number,
    color: number,
  ) {
    this.addSurface(
      52,
      10,
      (alongWidth, alongHeight) => {
        const around = alongWidth * fullTurn;
        const across = alongHeight * fullTurn;
        const normal: Place = [
          Math.sin(around) * Math.cos(across),
          Math.sin(across),
          Math.cos(around) * Math.cos(across),
        ];
        return [
          [
            width * Math.sin(around) + thickness * normal[0],
            centerY + thickness * normal[1],
            depth * Math.cos(around) + thickness * normal[2],
          ],
          normal,
        ];
      },
      color,
      { gloss: 1.15 },
    );
  }

  /** A straight line on the front. */
  addLine(
    [startX, startY]: FlatPlace,
    [endX, endY]: FlatPlace,
    z: number,
    thickness: number,
    color: number,
    glow = 0,
  ) {
    this.addBody(
      [(startX + endX) / 2, (startY + endY) / 2, z],
      [
        Math.hypot(startX - endX, startY - endY) / 2 + thickness,
        thickness,
        thickness,
      ],
      color,
      {
        roundness: 0.72,
        tilt: Math.atan2(endY - startY, endX - startX),
        detail: 14,
        glow,
      },
    );
  }

  /**
   * A tube along a smooth curve, for example a horn.
   *
   * @param radii from the start to the end of the curve
   * @param flatness how deep it is compared to its width
   */
  addTube(
    curve: readonly Place[],
    radii: readonly number[],
    color: number,
    {
      flatness = 1,
      detail = 14,
      ...finish
    }: Finish & { flatness?: number; detail?: number } = {},
  ) {
    const follow = (position: number): Place => [
      interpolate(
        curve.map(([x]) => x),
        position,
      ),
      interpolate(
        curve.map(([, y]) => y),
        position,
      ),
      interpolate(
        curve.map(([, , z]) => z),
        position,
      ),
    ];
    const find = (alongWidth: number, alongHeight: number): Place => {
      const center = follow(alongHeight);
      const direction = shorten(
        subtract(
          follow(Math.min(1, alongHeight + 0.01)),
          follow(Math.max(0, alongHeight - 0.01)),
        ),
      );
      const isTowardsPlayer = Math.abs(direction[2]) > 0.9;
      const side = shorten(
        cross(direction, isTowardsPlayer ? [0, -1, 0] : [0, 0, 1]),
      );
      const front = cross(side, direction);
      const angle = alongWidth * fullTurn;
      const radius = Math.max(0, interpolate(radii, alongHeight));
      const sideways = Math.sin(angle) * radius;
      const forwards = Math.cos(angle) * radius * flatness;
      return [
        center[0] + side[0] * sideways + front[0] * forwards,
        center[1] + side[1] * sideways + front[1] * forwards,
        center[2] + side[2] * sideways + front[2] * forwards,
      ];
    };
    this.addSurface(
      detail,
      Math.max(6, (curve.length - 1) * 5),
      withNormal(find),
      color,
      finish,
    );
  }

  /** A ring that faces the player. */
  addHoop(
    [centerX, centerY, centerZ]: Place,
    [width, height]: FlatPlace,
    thickness: number,
    color: number,
    finish: Finish = {},
  ) {
    this.addSurface(
      48,
      10,
      (alongWidth, alongHeight) => {
        const around = alongWidth * fullTurn;
        const across = alongHeight * fullTurn;
        const normal: Place = [
          Math.sin(around) * Math.cos(across),
          Math.cos(around) * Math.cos(across),
          Math.sin(across),
        ];
        return [
          [
            centerX + width * Math.sin(around) + thickness * normal[0],
            centerY + height * Math.cos(around) + thickness * normal[1],
            centerZ + thickness * normal[2],
          ],
          normal,
        ];
      },
      color,
      finish,
    );
  }

  /**
   * Something turned like on a potter's wheel, for example a hat.
   *
   * @param profile radius and height, from the bottom to the top
   * @param depth compared to the width
   * @param bend moves places afterwards, for everything that is not round
   */
  addTurned(
    profile: readonly FlatPlace[],
    color: number,
    {
      depth = 0.86,
      detail = 44,
      bend = (place) => place,
      ...finish
    }: Finish & {
      depth?: number;
      detail?: number;
      bend?: (place: Place) => Place;
    } = {},
  ) {
    const find = (alongWidth: number, alongHeight: number): Place => {
      const angle = alongWidth * fullTurn;
      const radius = Math.max(
        0,
        interpolate(
          profile.map(([distance]) => distance),
          alongHeight,
        ),
      );
      const height = interpolate(
        profile.map(([, y]) => y),
        alongHeight,
      );
      return bend([
        Math.sin(angle) * radius,
        height,
        Math.cos(angle) * radius * depth,
      ]);
    };
    this.addSurface(
      detail,
      (profile.length - 1) * 4,
      withNormal(find),
      color,
      finish,
    );
  }

  /**
   * A wall around the head whose upper edge goes up and down, for example a
   * crown.
   *
   * @param findTop height at an angle, 0 is in the front
   * @param trim runs along the upper edge
   */
  addWall(
    bottom: number,
    findTop: (angle: number) => number,
    [width, depth]: FlatPlace,
    color: number,
    {
      flare = 0.1,
      detail = 64,
      trim,
      ...finish
    }: Finish & {
      /** How much wider it is for each unit of height. */
      flare?: number;
      detail?: number;
      trim?: { color: number; thickness: number };
    } = {},
  ) {
    const findPlace = (angle: number, share: number): Place => {
      const height = (findTop(angle) - bottom) * share;
      const spread = 1 + flare * height;
      return [
        Math.sin(angle) * width * spread,
        bottom + height,
        Math.cos(angle) * depth * spread,
      ];
    };
    this.addSurface(
      detail,
      6,
      withNormal((alongWidth, alongHeight) =>
        findPlace(alongWidth * fullTurn, alongHeight),
      ),
      color,
      finish,
    );
    if (!trim) return;
    this.addSurface(
      detail,
      8,
      withNormal((alongWidth, alongHeight) => {
        const angle = alongWidth * fullTurn;
        const [x, y, z] = findPlace(angle, 1);
        const across = alongHeight * fullTurn;
        const outwards = trim.thickness * Math.cos(across);
        return [
          x + Math.sin(angle) * outwards,
          y + trim.thickness * Math.sin(across),
          z + Math.cos(angle) * outwards,
        ];
      }),
      trim.color,
      finish,
    );
  }

  /** The half of a round shape that is away from the player. */
  addDome(
    [centerX, centerY, centerZ]: Place,
    [width, height, depth]: Place,
    color: number,
    finish: Finish = {},
  ) {
    this.addSurface(
      44,
      14,
      (alongWidth, alongHeight) => {
        const around = alongWidth * fullTurn;
        const backwards = (alongHeight * Math.PI) / 2;
        const direction: Place = [
          Math.sin(around) * Math.cos(backwards),
          Math.cos(around) * Math.cos(backwards),
          -Math.sin(backwards),
        ];
        return [
          [
            centerX + width * direction[0],
            centerY + height * direction[1],
            centerZ + depth * direction[2],
          ],
          direction,
        ];
      },
      color,
      finish,
    );
  }

  /**
   * A flat shape with a slightly rounded front, for example a star.
   *
   * @param outline around the center, counterclockwise
   * @param turn 0 faces the player, more turns it to the right
   * @param lean how far it leans back
   */
  addPlate(
    [centerX, centerY, centerZ]: Place,
    outline: readonly FlatPlace[],
    thickness: number,
    color: number,
    {
      turn = 0,
      lean = 0,
      ...finish
    }: Finish & { turn?: number; lean?: number } = {},
  ) {
    const rotate = ([x, y, z]: Place): Place => {
      const leaningY = y * Math.cos(lean) + z * Math.sin(lean);
      const leaningZ = z * Math.cos(lean) - y * Math.sin(lean);
      return [
        x * Math.cos(turn) + leaningZ * Math.sin(turn),
        leaningY,
        leaningZ * Math.cos(turn) - x * Math.sin(turn),
      ];
    };
    const add = (place: Place, normal: Place) => {
      const [x, y, z] = rotate(place);
      return this.addVertex(
        [centerX + x, centerY + y, centerZ + z],
        rotate(shorten(normal)),
        color,
        finish,
      );
    };
    const front = add([0, 0, thickness], [0, 0, 1]);
    const back = add([0, 0, -thickness], [0, 0, -1]);
    outline.forEach(([x, y], index) => {
      const [nextX, nextY] = outline[(index + 1) % outline.length] ?? [x, y];
      for (const [middle, side] of [
        [front, 1],
        [back, -1],
      ] as const) {
        const edge = side * thickness * 0.55;
        const from = add([x, y, edge], [x, y, side * 0.45]);
        const to = add([nextX, nextY, edge], [nextX, nextY, side * 0.45]);
        this.triangles.push([middle, from, to]);
      }
      const outwards: Place = [nextY - y, x - nextX, 0];
      const corners = [
        add([x, y, thickness * 0.55], outwards),
        add([nextX, nextY, thickness * 0.55], outwards),
        add([nextX, nextY, -thickness * 0.55], outwards),
        add([x, y, -thickness * 0.55], outwards),
      ] as const;
      this.triangles.push(
        [corners[0], corners[1], corners[2]],
        [corners[0], corners[2], corners[3]],
      );
    });
  }
}
