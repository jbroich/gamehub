/**
 * Where everything is, in meters. The entrance is at 0, 0. The hall is behind
 * it, so z gets smaller on the way in. The hub places every game by its order
 * in the catalog and knows nothing else about it.
 */
export interface FloorPlace {
  x: number;
  z: number;
}

export interface GamePlace {
  slug: string;
  machine: FloorPlace;
  /** Which way the machine looks, see `createPlacement`. */
  heading: number;
  /** Where players stand in front of it. */
  front: FloorPlace;
}

export const wallDistance = 9;
/** Only up to here, so that nobody walks through a machine. */
const walkableDistance = 6;
const machineDistance = 7.6;
const machineGap = 3.8;
const firstMachine = -3.5;
/** The machines look to the other side and a little towards the entrance. */
const machineHeading = Math.PI / 3;
const standingDistance = 1.85;
const shortestHall = 24;
const nearestEdge = 3;

/** How close somebody has to be to a machine to use it. */
const reach = 1.6;

/** Where those stand who are online, but somewhere else. */
export const stage = { x: 0, z: -9.5, radius: 4.3 } as const;
const stageRows = [5, 6, 7];
export const stagePlaceCount = stageRows.reduce((sum, count) => sum + count);

export function placeGames(slugs: readonly string[]): GamePlace[] {
  return slugs.map((slug, index) => {
    const side = index % 2 === 0 ? -1 : 1;
    const heading = -side * machineHeading;
    const machine = {
      x: side * machineDistance,
      z: firstMachine - Math.floor(index / 2) * machineGap,
    };
    return {
      slug,
      machine,
      heading,
      front: {
        x: machine.x + Math.sin(heading) * standingDistance,
        z: machine.z + Math.cos(heading) * standingDistance,
      },
    };
  });
}

export function calculateHallLength(gameCount: number): number {
  const lastMachine = -firstMachine + Math.ceil(gameCount / 2) * machineGap;
  return Math.max(shortestHall, lastMachine + 2);
}

/** The next place where somebody can stand. */
export function keepInHall(
  { x, z }: FloorPlace,
  hallLength: number,
): FloorPlace {
  return {
    x: Math.max(-walkableDistance, Math.min(walkableDistance, x)),
    z: Math.max(1.5 - hallLength, Math.min(nearestEdge, z)),
  };
}

export const measureDistance = (from: FloorPlace, to: FloorPlace): number =>
  Math.hypot(to.x - from.x, to.z - from.z);

/** The game whose machine is right in front of somebody. */
export function findGameInReach(
  games: readonly GamePlace[],
  place: FloorPlace,
): GamePlace | undefined {
  return games.find(({ front }) => measureDistance(front, place) < reach);
}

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
    height: row * 0.75,
  };
}

/** Keeps the places of those who stay, so that nobody jumps around. */
export function assignStagePlaces(
  previousPlaces: ReadonlyMap<string, number>,
  userIds: readonly string[],
): Map<string, number> {
  const places = new Map<string, number>();
  for (const userId of userIds) {
    const place = previousPlaces.get(userId);
    if (place !== undefined) places.set(userId, place);
  }
  const taken = new Set(places.values());
  let nextPlace = 0;
  for (const userId of userIds) {
    if (places.has(userId)) continue;
    while (taken.has(nextPlace)) nextPlace++;
    if (nextPlace >= stagePlaceCount) break;
    places.set(userId, nextPlace);
    taken.add(nextPlace);
  }
  return places;
}
