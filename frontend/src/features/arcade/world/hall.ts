/**
 * Where everything is, in meters. The entrance is at 0, 0. The hall is behind
 * it, so z gets smaller on the way in. It is always equally large: the games are
 * on the monitor, and only the lobbies that are open right now have a place.
 */
export interface FloorPlace {
  x: number;
  z: number;
}

/** The round floor, which floats above the city. */
export const floor = { x: 0, z: -13, radius: 27 } as const;

/** Only up to here, so that nobody walks through a portal or off the floor. */
const walkable = { side: 10, front: 2.5, back: -22.6 } as const;

/** Where those stand who are online, but somewhere else. */
export const stage = { x: 0, z: -10.5, radius: 4.4 } as const;
const stageRows = [5, 6, 7];
export const stagePlaceCount = stageRows.reduce((sum, count) => sum + count);

/** A part of a cylinder whose middle is in front of it. */
export const monitor = {
  width: 20,
  height: 8.4,
  /** Of the lower edge */
  bottom: 4,
  /** Of the middle, which is the furthest away */
  z: -33,
  curveRadius: 26,
} as const;

/** The desk in front of the monitor, and where players stand at it. */
export const desk = { x: 0, z: -24.4 } as const;
const deskFront = { x: 0, z: -22.4 };
const deskReach = 2.6;

export interface Portal {
  place: FloorPlace;
  /** Which way it looks, see `createPlacement`. */
  heading: number;
  /** Where players stand in front of it. */
  front: FloorPlace;
}

const portalReach = 1.9;

/** In pairs, from the entrance to the back. */
export const portals: readonly Portal[] = [-4, -11, -18].flatMap((z) =>
  [-1, 1].map((side) => {
    const heading = -side * 1.15;
    const place = { x: side * 13, z };
    return {
      place,
      heading,
      front: {
        x: place.x + Math.sin(heading) * 3.6,
        z: place.z + Math.cos(heading) * 3.6,
      },
    };
  }),
);

/** What somebody can stand in front of: the desk, or a portal by its index. */
export type Spot = "MONITOR" | number;

export const getSpotFront = (spot: Spot): FloorPlace | undefined =>
  spot === "MONITOR" ? deskFront : portals[spot]?.front;

/** @param openPortals the ones that lead somewhere */
export function findSpotInReach(
  place: FloorPlace,
  openPortals: Iterable<number>,
): Spot | undefined {
  if (measureDistance(place, deskFront) < deskReach) return "MONITOR";
  for (const index of openPortals) {
    const portal = portals[index];
    if (portal && measureDistance(place, portal.front) < portalReach) {
      return index;
    }
  }
  return undefined;
}

/** The next place where somebody can stand. */
export function keepInHall({ x, z }: FloorPlace): FloorPlace {
  return {
    x: Math.max(-walkable.side, Math.min(walkable.side, x)),
    z: Math.max(walkable.back, Math.min(walkable.front, z)),
  };
}

export const measureDistance = (from: FloorPlace, to: FloorPlace): number =>
  Math.hypot(to.x - from.x, to.z - from.z);

/**
 * On the stage in the middle of the hall, in rows that get higher to the back.
 *
 * @param index less than `stagePlaceCount`
 */
export function placeOnStage(index: number): FloorPlace & { height: number } {
  let row = 0;
  let place = index;
  while (place >= (stageRows[row] ?? Infinity)) {
    place -= stageRows[row] ?? 0;
    row++;
  }
  const count = stageRows[row] ?? 1;
  const middle = (count - 1) / 2;
  // From the middle to the sides, so that few people do not stand at the edge.
  const steps = Math.ceil(place / 2) * (place % 2 === 0 ? 1 : -1);
  return {
    x: stage.x + (Math.floor(middle) + steps - middle) * -1.35,
    z: stage.z + 1.5 - row * 1.5,
    height: 0.25 + row * 0.75,
  };
}

/**
 * Keeps the places of those who stay, so that nothing jumps around. Whoever
 * comes last gets none if there are too many.
 */
export function assignPlaces(
  previousPlaces: ReadonlyMap<string, number>,
  ids: readonly string[],
  placeCount: number,
): Map<string, number> {
  const places = new Map<string, number>();
  for (const id of ids) {
    const place = previousPlaces.get(id);
    if (place !== undefined) places.set(id, place);
  }
  const taken = new Set(places.values());
  let nextPlace = 0;
  for (const id of ids) {
    if (places.has(id)) continue;
    while (taken.has(nextPlace)) nextPlace++;
    if (nextPlace >= placeCount) break;
    places.set(id, nextPlace);
    taken.add(nextPlace);
  }
  return places;
}

/**
 * A place on the monitor.
 *
 * @param alongWidth from 0 to 1, from the left to the right
 * @param alongHeight from 0 to 1, from the bottom to the top
 */
export function placeOnMonitor(
  alongWidth: number,
  alongHeight: number,
): readonly [x: number, y: number, z: number] {
  const { width, height, bottom, z, curveRadius } = monitor;
  const angle = ((alongWidth - 0.5) * width) / curveRadius;
  return [
    Math.sin(angle) * curveRadius,
    bottom + alongHeight * height,
    z + curveRadius * (1 - Math.cos(angle)),
  ];
}

/** Which place of the monitor somebody looks at, like for `placeOnMonitor`. */
export function findOnMonitor(
  [eyeX, eyeY, eyeZ]: readonly [number, number, number],
  [x, y, z]: readonly [number, number, number],
): { alongWidth: number; alongHeight: number } | undefined {
  const { width, height, bottom, curveRadius } = monitor;
  const middleZ = monitor.z + curveRadius;
  // Where the direction leaves the cylinder
  const a = x * x + z * z;
  const b = eyeX * x + (eyeZ - middleZ) * z;
  const c = eyeX * eyeX + (eyeZ - middleZ) ** 2 - curveRadius ** 2;
  const root = b * b - a * c;
  if (root < 0 || a === 0) return undefined;
  const distance = (-b + Math.sqrt(root)) / a;
  const hitZ = eyeZ + z * distance;
  if (distance <= 0 || hitZ > middleZ) return undefined;
  const angle = Math.asin((eyeX + x * distance) / curveRadius);
  const alongWidth = (angle * curveRadius) / width + 0.5;
  const alongHeight = (eyeY + y * distance - bottom) / height;
  const isOutside = [alongWidth, alongHeight].some(
    (share) => share < 0 || share > 1,
  );
  return isOutside ? undefined : { alongWidth, alongHeight };
}
