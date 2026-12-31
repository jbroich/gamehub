import {
  Sculpture,
  type Finish,
  type Place,
  type Triangle,
  type Vertex,
} from "../../catalog/robot/shapes";
import { shorten } from "./matrix";

/** What the graphics card draws on a surface, see `coverings` in shaders.ts. */
export type Covering = "PLATES" | "WINDOWS";

/** A corner that also knows where it is on its surface, in cells of the covering. */
export interface CoveredVertex extends Vertex {
  along?: number;
  upwards?: number;
  covering?: Covering;
}

export interface HallModel {
  vertices: CoveredVertex[];
  triangles: Triangle[];
}

export type FlatPlace = readonly [number, number];

export interface Material extends Finish {
  covering?: Covering;
  /** Cells of the covering for each meter */
  density?: number;
}

/** Where a part belongs. It is turned around itself first, then moved. */
interface Arrangement {
  at?: Place;
  /** To the left and right, like everything in the hall */
  heading?: number;
  /** Forwards and backwards */
  pitch?: number;
  /** Like a steering wheel */
  roll?: number;
  size?: number;
}

const fullTurn = 2 * Math.PI;

const subtract = (a: Place, b: Place): Place => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];

const cross = (a: Place, b: Place): Place => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const dot = (a: Place, b: Place) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function findMiddle(places: readonly Place[]): Place {
  const sum = [0, 0, 0];
  for (const [x, y, z] of places) {
    sum[0] = (sum[0] ?? 0) + x;
    sum[1] = (sum[1] ?? 0) + y;
    sum[2] = (sum[2] ?? 0) + z;
  }
  const count = Math.max(1, places.length);
  return [(sum[0] ?? 0) / count, (sum[1] ?? 0) / count, (sum[2] ?? 0) / count];
}

/** A rectangle without its corners, around 0, 0. */
export const createBeveledSection = (
  halfWidth: number,
  halfHeight: number,
  bevel: number,
): FlatPlace[] => [
  [-halfWidth, -halfHeight + bevel],
  [-halfWidth + bevel, -halfHeight],
  [halfWidth - bevel, -halfHeight],
  [halfWidth, -halfHeight + bevel],
  [halfWidth, halfHeight - bevel],
  [halfWidth - bevel, halfHeight],
  [-halfWidth + bevel, halfHeight],
  [-halfWidth, halfHeight - bevel],
];

/**
 * Adds everything with hard edges to the round shapes of the robots: blocks,
 * plates and segments, like on machines and buildings. They need far fewer
 * triangles, so there can be many more of them.
 */
export class Construction extends Sculpture {
  /** Turns and moves everything that is added meanwhile. */
  arrange(
    { at = [0, 0, 0], heading = 0, pitch = 0, roll = 0, size = 1 }: Arrangement,
    build: () => void,
  ) {
    const start = this.vertices.length;
    build();
    const turn = ([x, y, z]: Place): Place => {
      const rolledX = x * Math.cos(roll) - y * Math.sin(roll);
      const rolledY = y * Math.cos(roll) + x * Math.sin(roll);
      const pitchedY = rolledY * Math.cos(pitch) - z * Math.sin(pitch);
      const pitchedZ = z * Math.cos(pitch) + rolledY * Math.sin(pitch);
      return [
        rolledX * Math.cos(heading) + pitchedZ * Math.sin(heading),
        pitchedY,
        pitchedZ * Math.cos(heading) - rolledX * Math.sin(heading),
      ];
    };
    for (let index = start; index < this.vertices.length; index++) {
      const vertex = this.vertices[index];
      if (!vertex) continue;
      const [x, y, z] = turn([vertex.x, vertex.y, vertex.z]);
      vertex.x = x * size + at[0];
      vertex.y = y * size + at[1];
      vertex.z = z * size + at[2];
      [vertex.normalX, vertex.normalY, vertex.normalZ] = turn([
        vertex.normalX,
        vertex.normalY,
        vertex.normalZ,
      ]);
    }
  }

  /** The same thing several times around the middle. */
  repeatAround(count: number, build: (index: number) => void, start = 0) {
    for (let index = 0; index < count; index++) {
      const heading = ((index + start) / count) * fullTurn;
      this.arrange({ heading }, () => build(index));
    }
  }

  /** @param side -1 on the left, 1 on the right */
  repeatOnBothSides(build: (side: -1 | 1) => void) {
    build(-1);
    build(1);
  }

  private addCorner(
    [x, y, z]: Place,
    [normalX, normalY, normalZ]: Place,
    color: number,
    { gloss = 0.6, glow = 0, covering, density = 1 }: Material,
    [along, upwards]: FlatPlace = [0, 0],
  ): CoveredVertex {
    const vertex: CoveredVertex = {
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
      along: along * density,
      upwards: upwards * density,
      ...(covering && { covering }),
    };
    this.vertices.push(vertex);
    return vertex;
  }

  /**
   * A flat polygon.
   *
   * @param inside which side nobody sees
   */
  private addFace(
    places: readonly Place[],
    inside: Place,
    color: number,
    material: Material,
    spots?: readonly FlatPlace[],
  ) {
    const [first, second, third] = places;
    if (!first || !second || !third) return;
    let normal = shorten(
      cross(subtract(second, first), subtract(third, first)),
    );
    if (dot(normal, subtract(findMiddle(places), inside)) < 0) {
      normal = [-normal[0], -normal[1], -normal[2]];
    }
    const corners = places.map((place, index) =>
      this.addCorner(place, normal, color, material, spots?.[index]),
    );
    this.connectCorners(corners);
  }

  private connectCorners(corners: readonly Vertex[]) {
    const [first] = corners;
    for (let index = 1; index < corners.length - 1; index++) {
      const second = corners[index];
      const third = corners[index + 1];
      if (first && second && third) this.triangles.push([first, second, third]);
    }
  }

  /**
   * A block whose edges catch the light.
   *
   * @param halfSize from the middle to the sides
   * @param top how wide and deep it is at the top, compared to the bottom
   * @param shift how far the top is moved, to the right and forwards
   */
  addBlock(
    [centerX, centerY, centerZ]: Place,
    [width, height, depth]: Place,
    color: number,
    {
      bevel = Math.min(0.06, width * 0.4, height * 0.4, depth * 0.4),
      top: [topWidth, topDepth] = [1, 1],
      shift: [shiftX, shiftZ] = [0, 0],
      ...material
    }: Material & {
      bevel?: number;
      top?: FlatPlace;
      shift?: FlatPlace;
    } = {},
  ) {
    const bend = ([x, y, z]: Place): Place => {
      const share = (y / height + 1) / 2;
      return [
        centerX + x * (1 + (topWidth - 1) * share) + shiftX * share,
        centerY + y,
        centerZ + z * (1 + (topDepth - 1) * share) + shiftZ * share,
      ];
    };
    const inside = bend([0, 0, 0]);
    const signs = [-1, 1] as const;
    /** The place of a corner that belongs to one of its three faces */
    const findPlace = (axis: 0 | 1 | 2, x: number, y: number, z: number) =>
      bend([
        x * (width - (axis === 0 ? 0 : bevel)),
        y * (height - (axis === 1 ? 0 : bevel)),
        z * (depth - (axis === 2 ? 0 : bevel)),
      ]);
    const normals = new Map<string, Place>();
    for (const side of signs) {
      const faces = [
        {
          axis: 0,
          corners: [
            [side, -1, -1],
            [side, -1, 1],
            [side, 1, 1],
            [side, 1, -1],
          ],
        },
        {
          axis: 1,
          corners: [
            [-1, side, -1],
            [1, side, -1],
            [1, side, 1],
            [-1, side, 1],
          ],
        },
        {
          axis: 2,
          corners: [
            [-1, -1, side],
            [1, -1, side],
            [1, 1, side],
            [-1, 1, side],
          ],
        },
      ] as const;
      for (const { axis, corners } of faces) {
        const places = corners.map(([x, y, z]) => findPlace(axis, x, y, z));
        this.addFace(
          places,
          inside,
          color,
          material,
          places.map(([x, y, z]) =>
            axis === 0
              ? [z - centerZ, y]
              : axis === 1
                ? [x - centerX, z]
                : [x - centerX, y],
          ),
        );
        const last = this.vertices[this.vertices.length - 1];
        if (last) {
          normals.set(`${axis} ${side}`, [
            last.normalX,
            last.normalY,
            last.normalZ,
          ]);
        }
      }
    }
    // The edges lead from the light of one face to that of the next.
    const edge: Material = {
      ...(material.gloss !== undefined && { gloss: material.gloss }),
      ...(material.glow !== undefined && { glow: material.glow }),
    };
    const addPoint = (axis: 0 | 1 | 2, corner: Place) =>
      this.addCorner(
        findPlace(axis, ...corner),
        normals.get(`${axis} ${corner[axis]}`) ?? [0, 1, 0],
        color,
        edge,
      );
    for (const [first, second, third] of [
      [0, 1, 2],
      [1, 2, 0],
      [2, 0, 1],
    ] as const) {
      for (const firstSide of signs) {
        for (const secondSide of signs) {
          const [start, end] = signs.map((thirdSide) => {
            const corner: [number, number, number] = [0, 0, 0];
            corner[first] = firstSide;
            corner[second] = secondSide;
            corner[third] = thirdSide;
            return corner;
          });
          if (!start || !end) continue;
          this.connectCorners([
            addPoint(first, start),
            addPoint(first, end),
            addPoint(second, end),
            addPoint(second, start),
          ]);
        }
      }
    }
    for (const x of signs) {
      for (const y of signs) {
        for (const z of signs) {
          const corner = [x, y, z] as const;
          this.connectCorners([
            addPoint(0, corner),
            addPoint(1, corner),
            addPoint(2, corner),
          ]);
        }
      }
    }
  }

  /**
   * Turned like on a potter's wheel, but every place of the profile is an edge.
   *
   * @param profile radius and height, from the bottom to the top
   * @param isFaceted has flat sides, like a nut
   */
  addProfile(
    profile: readonly FlatPlace[],
    color: number,
    {
      sides = 32,
      isFaceted = sides <= 12,
      ...material
    }: Material & { sides?: number; isFaceted?: boolean } = {},
  ) {
    const widest = Math.max(...profile.map(([radius]) => radius));
    // Whole cells, so that the covering has no seam
    const density = material.density ?? 1;
    const cells = Math.max(1, Math.round((fullTurn * widest * density) / 1.7));
    const around = (cells * 1.7) / density;
    let length = 0;
    profile.slice(1).forEach(([radius, height], index) => {
      const [previousRadius, previousHeight] = profile[index] ?? [0, 0];
      const step = Math.hypot(radius - previousRadius, height - previousHeight);
      if (step === 0) return;
      const outwards = (height - previousHeight) / step;
      const upwards = (previousRadius - radius) / step;
      const add = (
        side: number,
        ringRadius: number,
        ringHeight: number,
        spot: number,
        normalSide: number,
      ) => {
        const angle = (side / sides) * fullTurn;
        const normalAngle = (normalSide / sides) * fullTurn;
        return this.addCorner(
          [
            Math.sin(angle) * ringRadius,
            ringHeight,
            Math.cos(angle) * ringRadius,
          ],
          [
            Math.sin(normalAngle) * outwards,
            upwards,
            Math.cos(normalAngle) * outwards,
          ],
          color,
          material,
          [(side / sides) * around, spot],
        );
      };
      let previous: readonly [Vertex, Vertex] | undefined;
      for (let side = 0; side <= sides; side++) {
        const addPair = (normalSide: number) =>
          [
            add(side, previousRadius, previousHeight, length, normalSide),
            add(side, radius, height, length + step, normalSide),
          ] as const;
        const current = addPair(isFaceted ? side - 0.5 : side);
        if (previous) {
          this.connectCorners([
            previous[0],
            current[0],
            current[1],
            previous[1],
          ]);
        }
        previous = isFaceted ? addPair(side + 0.5) : current;
      }
      length += step;
    });
  }

  /**
   * A skin over cross-sections with the same number of places each.
   *
   * @param isLoop the last one leads to the first one again
   * @param isSmooth without edges between the sections
   */
  addShell(
    sections: readonly (readonly Place[])[],
    color: number,
    {
      isLoop = false,
      isSmooth = true,
      ...material
    }: Material & { isLoop?: boolean; isSmooth?: boolean } = {},
  ) {
    const middles = sections.map(findMiddle);
    const partCount = isLoop ? sections.length : sections.length - 1;
    const read = (index: number) => sections[index % sections.length] ?? [];
    const sideCount = read(0).length;
    const normals = Array.from({ length: partCount }, (_, part) =>
      Array.from({ length: sideCount }, (_, side): Place => {
        const first = read(part)[side];
        const second = read(part)[(side + 1) % sideCount];
        const third = read(part + 1)[side];
        const fourth = read(part + 1)[(side + 1) % sideCount];
        const middle = middles[part];
        if (!first || !second || !third || !fourth || !middle) return [0, 1, 0];
        const normal = shorten(
          cross(subtract(fourth, first), subtract(third, second)),
        );
        const isOutwards =
          dot(normal, subtract(findMiddle([first, second]), middle)) >= 0;
        return isOutwards ? normal : [-normal[0], -normal[1], -normal[2]];
      }),
    );
    const findNormal = (part: number, side: number, end: 0 | 1): Place => {
      const own = normals[part]?.[side] ?? [0, 1, 0];
      if (!isSmooth) return own;
      const neighborIndex = part + (end ? 1 : -1);
      const neighbor =
        normals[
          isLoop ? (neighborIndex + partCount) % partCount : neighborIndex
        ]?.[side] ?? own;
      return shorten([
        own[0] + neighbor[0],
        own[1] + neighbor[1],
        own[2] + neighbor[2],
      ]);
    };
    let along = 0;
    for (let part = 0; part < partCount; part++) {
      const step = Math.hypot(
        ...subtract(
          middles[(part + 1) % middles.length] ?? [0, 0, 0],
          middles[part] ?? [0, 0, 0],
        ),
      );
      let around = 0;
      for (let side = 0; side < sideCount; side++) {
        const nextSide = (side + 1) % sideCount;
        const places = [
          read(part)[side],
          read(part + 1)[side],
          read(part + 1)[nextSide],
          read(part)[nextSide],
        ] as const;
        const [first, second, third, fourth] = places;
        if (!first || !second || !third || !fourth) continue;
        const width = Math.hypot(...subtract(fourth, first));
        const start = findNormal(part, side, 0);
        const end = findNormal(part, side, 1);
        this.connectCorners([
          this.addCorner(first, start, color, material, [along, around]),
          this.addCorner(second, end, color, material, [along + step, around]),
          this.addCorner(third, end, color, material, [
            along + step,
            around + width,
          ]),
          this.addCorner(fourth, start, color, material, [
            along,
            around + width,
          ]),
        ]);
        around += width;
      }
      along += step;
    }
    if (isLoop) return;
    // The ends are too small for windows.
    const plain = { ...material, covering: undefined };
    this.addFace(read(0), middles[1] ?? [0, 0, 0], color, plain);
    this.addFace(
      read(sections.length - 1),
      middles[sections.length - 2] ?? [0, 0, 0],
      color,
      plain,
    );
  }

  /**
   * A part of a ring that faces the player.
   *
   * @param from in radians, clockwise from the top
   */
  addArc(
    [innerRadius, outerRadius]: FlatPlace,
    halfDepth: number,
    [from, to]: FlatPlace,
    color: number,
    {
      bevel = 0.05,
      steps = Math.max(2, Math.ceil(Math.abs(to - from) / 0.14)),
      ...material
    }: Material & { bevel?: number; steps?: number } = {},
  ) {
    const middle = (innerRadius + outerRadius) / 2;
    const section = createBeveledSection(
      (outerRadius - innerRadius) / 2,
      halfDepth,
      bevel,
    );
    const isLoop = Math.abs(to - from) > fullTurn - 0.001;
    this.addShell(
      Array.from({ length: isLoop ? steps : steps + 1 }, (_, step) => {
        const angle = from + (step / steps) * (to - from);
        return section.map(([outwards, forwards]): Place => [
          Math.sin(angle) * (middle + outwards),
          Math.cos(angle) * (middle + outwards),
          forwards,
        ]);
      }),
      color,
      { ...material, isLoop },
    );
  }

  /** The same, but it lies on the floor. The angle 0 is in the front. */
  addFlatArc(
    radii: FlatPlace,
    height: number,
    halfHeight: number,
    angles: FlatPlace,
    color: number,
    options: Parameters<Construction["addArc"]>[4] = {},
  ) {
    this.arrange({ at: [0, height, 0], pitch: Math.PI / 2 }, () =>
      this.addArc(radii, halfHeight, angles, color, options),
    );
  }

  /**
   * A thick plate with any outline that its middle can see completely.
   *
   * @param outline around 0, 0
   */
  addSlab(
    outline: readonly FlatPlace[],
    halfDepth: number,
    color: number,
    { bevel = 0.04, ...material }: Material & { bevel?: number } = {},
  ) {
    const inner = outline.map(([x, y]): FlatPlace => {
      const share = Math.max(0.2, 1 - bevel / (Math.hypot(x, y) || 1));
      return [x * share, y * share];
    });
    const layer = (places: readonly FlatPlace[], z: number) =>
      places.map(([x, y]): Place => [x, y, z]);
    const layers = [
      layer(inner, -halfDepth),
      layer(outline, -halfDepth + bevel),
      layer(outline, halfDepth - bevel),
      layer(inner, halfDepth),
    ];
    this.addShell(layers, color, { ...material, isSmooth: false });
  }

  /** With six sides, of course. It looks upwards. */
  addBolt([x, y, z]: Place, radius: number, color: number) {
    this.arrange({ at: [x, y, z] }, () =>
      this.addProfile(
        [
          [radius, 0],
          [radius, radius * 0.5],
          [radius * 0.7, radius * 0.75],
          [0, radius * 0.75],
        ],
        color,
        { sides: 6, gloss: 0.9 },
      ),
    );
  }

  /** Many small leaves on something round, instead of a green ball. */
  addLeaves(
    center: Place,
    [width, height, depth]: Place,
    count: number,
    colors: readonly number[],
    leafSize: number,
    random: () => number,
  ) {
    for (let index = 0; index < count; index++) {
      // Even all around, see the golden angle
      const upwards = 1 - (2 * (index + 0.5)) / count;
      const flat = Math.sqrt(1 - upwards * upwards);
      const angle = index * 2.39996 + random() * 0.5;
      const outwards: Place = [
        Math.sin(angle) * flat,
        upwards,
        Math.cos(angle) * flat,
      ];
      const distance = 0.82 + random() * 0.3;
      const middle: Place = [
        center[0] + outwards[0] * width * distance,
        center[1] + outwards[1] * height * distance,
        center[2] + outwards[2] * depth * distance,
      ];
      const twist: Place = [random() - 0.5, random() - 0.2, random() - 0.5];
      const side = shorten(cross(outwards, twist));
      const forward = shorten([
        cross(side, outwards)[0] + outwards[0] * 0.55,
        cross(side, outwards)[1] + outwards[1] * 0.55,
        cross(side, outwards)[2] + outwards[2] * 0.55,
      ]);
      const size = leafSize * (0.7 + random() * 0.6);
      const color = colors[Math.floor(random() * colors.length)] ?? 0;
      const move = (ahead: number, sideways: number, raised: number): Place => [
        middle[0] +
          (forward[0] * ahead + side[0] * sideways + outwards[0] * raised) *
            size,
        middle[1] +
          (forward[1] * ahead + side[1] * sideways + outwards[1] * raised) *
            size,
        middle[2] +
          (forward[2] * ahead + side[2] * sideways + outwards[2] * raised) *
            size,
      ];
      const normal = shorten([
        outwards[0] + forward[0] * 0.2,
        outwards[1] + 0.25,
        outwards[2] + forward[2] * 0.2,
      ]);
      const leaf = { gloss: 0.22 };
      this.connectCorners([
        this.addCorner(move(-1, 0, 0), normal, color, leaf),
        this.addCorner(move(0.1, 0.55, 0.12), normal, color, leaf),
        this.addCorner(move(1, 0, 0), normal, color, leaf),
        this.addCorner(move(0.1, -0.55, 0.12), normal, color, leaf),
      ]);
    }
  }
}

/** The same numbers every time, so that the hall always looks the same. */
export function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}
