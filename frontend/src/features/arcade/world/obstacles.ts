import {
  desk,
  floor,
  measureDistance,
  monitor,
  placeOnMonitor,
  portals,
  stage,
  type FloorPlace,
} from "./hall";

/** Something with round ends that nobody can walk through, seen from above. */
export interface Obstacle {
  from: FloorPlace;
  to: FloorPlace;
  radius: number;
  /**
   * How far somebody turns away to get past it, in degrees. Few where people
   * want to stop, many where they do not.
   */
  widestTurn: number;
}

/** On the floor, with the direction to the middle of it */
export interface Decoration extends FloorPlace {
  heading: number;
}

const placeAround =
  (distance: number) =>
  (angle: number): Decoration => ({
    x: floor.x + Math.sin(angle) * distance,
    z: floor.z - Math.cos(angle) * distance,
    heading: -angle,
  });

/** Where they hide neither the monitor nor a portal */
export const treePlaces = [
  -2.62, -2.02, -1.52, -1.06, 1.06, 1.52, 2.02, 2.62,
].map(placeAround(23.2));
export const planterPlaces = [-2.32, -1.78, -1.28, 1.28, 1.78, 2.32].map(
  placeAround(23.8),
);
export const lanternPlaces: readonly FloorPlace[] = [
  { x: -11.8, z: 1.8 },
  { x: 11.8, z: 1.8 },
  { x: -6.2, z: 9.4 },
  { x: 6.2, z: 9.4 },
];
export const statuePlaces: readonly FloorPlace[] = [
  { x: -15.5, z: -28 },
  { x: 15.5, z: -28 },
];

/** Half of a robot */
const robotRadius = 0.5;
/** Because numbers are not exact */
const tolerance = 0.005;
/** Up to the railing */
const walkableRadius = floor.radius - 0.9 - robotRadius;

const usualTurn = 60;
const createPost = (place: FloorPlace, radius: number): Obstacle => ({
  from: place,
  to: place,
  radius,
  widestTurn: usualTurn,
});

/** @param forwards how far in front of the middle, where it looks */
function createWall(
  { x, z, heading }: Decoration,
  halfWidth: number,
  radius: number,
  forwards = 0,
): Obstacle {
  const [sine, cosine] = [Math.sin(heading), Math.cos(heading)];
  const placeAt = (side: number): FloorPlace => ({
    x: x + sine * forwards + cosine * side,
    z: z + cosine * forwards - sine * side,
  });
  return {
    from: placeAt(-halfWidth),
    to: placeAt(halfWidth),
    radius,
    widestTurn: usualTurn,
  };
}

const gates = portals.map(({ place, heading }) => ({
  ...createWall({ ...place, heading }, 3.1, 0.65),
  widestTurn: 25,
}));
const statues = statuePlaces.map((place) => createPost(place, 3.2));

export const obstacles: readonly Obstacle[] = [
  { ...createWall({ ...stage, heading: 0 }, 3.1, 2.3), widestTurn: 95 },
  {
    ...createWall({ ...stage, heading: 0 }, 4.7, 0.8, -1.5),
    widestTurn: 95,
  },
  createWall({ ...desk, heading: 0 }, 1.5, 1),
  // Only its feet, so that everybody can walk behind it.
  createWall({ x: 0, z: monitor.z, heading: 0 }, 4.8, 1.5),
  ...gates,
  // The steps in front of them
  ...portals.map(({ place, heading }) => ({
    ...createWall({ ...place, heading }, 1.3, 1, 1.3),
    widestTurn: 25,
  })),
  ...statues,
  ...treePlaces.map((place) => createPost(place, 1.25)),
  ...planterPlaces.map((place) => createWall(place, 1.5, 0.6)),
  ...lanternPlaces.map((place) => createPost(place, 0.5)),
];

/** So high that the camera would be inside of them */
const highObstacles: readonly Obstacle[] = [
  ...gates,
  ...statues,
  ...treePlaces.map((place) => createPost(place, 2.4)),
  ...[0, 1, 2, 3].map((part) => {
    const [fromX, , fromZ] = placeOnMonitor(-0.1 + part * 0.3, 0);
    const [toX, , toZ] = placeOnMonitor(-0.1 + (part + 1) * 0.3, 0);
    return {
      from: { x: fromX, z: fromZ },
      to: { x: toX, z: toZ },
      radius: 1.4,
      widestTurn: usualTurn,
    };
  }),
];

function findNearestPart(
  place: FloorPlace,
  { from, to }: Pick<Obstacle, "from" | "to">,
) {
  const [x, z] = [to.x - from.x, to.z - from.z];
  const length = x * x + z * z;
  const share =
    length === 0
      ? 0
      : ((place.x - from.x) * x + (place.z - from.z) * z) / length;
  const inside = Math.max(0, Math.min(1, share));
  return { x: from.x + x * inside, z: from.z + z * inside };
}

const measureToSurface = (place: FloorPlace, obstacle: Obstacle): number =>
  measureDistance(place, findNearestPart(place, obstacle)) - obstacle.radius;

/** How far a robot can walk in any direction, and what is there. */
export function measureFreeSpace(place: FloorPlace): {
  distance: number;
  /** Nothing if it is the railing */
  obstacle: Obstacle | undefined;
} {
  let distance = walkableRadius - measureDistance(place, floor);
  let obstacle: Obstacle | undefined;
  for (const candidate of obstacles) {
    const free = measureToSurface(place, candidate) - robotRadius;
    if (free < distance) [distance, obstacle] = [free, candidate];
  }
  return { distance, obstacle };
}

/** Whether a robot can walk there on a straight line. */
export function isWayFree(from: FloorPlace, to: FloorPlace): boolean {
  // The floor is round, so only the ends can be beyond the railing.
  if (
    measureDistance(from, floor) > walkableRadius + tolerance ||
    measureDistance(to, floor) > walkableRadius + tolerance
  )
    return false;
  const way = { from, to };
  return obstacles.every(
    (obstacle) =>
      measureBetween(way, obstacle) >=
      obstacle.radius + robotRadius - tolerance,
  );
}

type Line = Pick<Obstacle, "from" | "to">;

/** How close two lines get to each other */
function measureBetween(first: Line, second: Line): number {
  const findSide = ({ from, to }: Line, { x, z }: FloorPlace) =>
    Math.sign((to.x - from.x) * (z - from.z) - (to.z - from.z) * (x - from.x));
  const isCrossed =
    findSide(first, second.from) * findSide(first, second.to) < 0 &&
    findSide(second, first.from) * findSide(second, first.to) < 0;
  if (isCrossed) return 0;
  const measure = (place: FloorPlace, line: Line) =>
    measureDistance(place, findNearestPart(place, line));
  return Math.min(
    measure(first.from, second),
    measure(first.to, second),
    measure(second.from, first),
    measure(second.to, first),
  );
}

/** The next place where somebody can stand. */
export function keepOnFloor(place: FloorPlace): FloorPlace {
  let kept = place;
  // Whatever pushes somebody away can push them into something else.
  for (let attempt = 0; attempt < 24; attempt++) {
    const { distance, obstacle } = measureFreeSpace(kept);
    if (distance >= 0) return kept;
    const middle = obstacle ? findNearestPart(kept, obstacle) : floor;
    const length = measureDistance(middle, kept);
    const wanted = obstacle
      ? obstacle.radius + robotRadius + 0.001
      : walkableRadius - 0.001;
    const share = wanted / (length || 1);
    kept = {
      x: middle.x + (kept.x - middle.x) * share,
      z: middle.z + (length === 0 ? wanted : (kept.z - middle.z) * share),
    };
  }
  return kept;
}

/**
 * How far the camera can be away from the player before something is between
 * them. What the player stands below does not count.
 *
 * @param direction from the player to the camera, with a length of 1
 */
export function measureCameraSpace(
  player: FloorPlace,
  direction: FloorPlace,
  longest: number,
): number {
  const candidates = highObstacles.filter(
    (obstacle) => measureToSurface(player, obstacle) > 0,
  );
  const step = 0.2;
  for (let distance = 0; distance < longest; distance += step) {
    const place = {
      x: player.x + direction.x * distance,
      z: player.z + direction.z * distance,
    };
    if (candidates.some((obstacle) => measureToSurface(place, obstacle) < 0)) {
      return Math.max(0, distance - step);
    }
  }
  return longest;
}
