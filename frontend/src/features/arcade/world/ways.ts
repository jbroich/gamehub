import { floor, measureDistance, type FloorPlace } from "./hall";
import {
  isWayFree,
  keepOnFloor,
  measureFreeSpace,
  obstacles,
  type Obstacle,
} from "./obstacles";
import { findNearestTurn } from "./Walker";

const furthest = 60;
/** Whoever has less space in front of them starts to walk around it. */
const wantedSpace = 1.5;
/** In degrees */
const turnStep = 5;
/** Along the railing, but only if they do not walk straight towards it */
const widestTurnAtRailing = 60;
const straightTowardsRailing = 40;

/** Straight on until there is something. */
function walkStraight(
  place: FloorPlace,
  direction: FloorPlace,
  longest: number,
): { distance: number; obstacle: Obstacle | undefined } {
  let distance = 0;
  while (distance < longest) {
    // Along a wall there is never much space, but still a way.
    const next = Math.min(longest, distance + 0.04);
    const ahead = measureFreeSpace({
      x: place.x + direction.x * next,
      z: place.z + direction.z * next,
    });
    if (ahead.distance < -0.002) {
      return { distance, obstacle: ahead.obstacle };
    }
    distance = Math.min(longest, next + Math.max(0, ahead.distance));
  }
  return { distance, obstacle: undefined };
}

/**
 * How far somebody gets in a direction, so that the others learn where they
 * walk before they stop. Past an obstacle if there is one.
 *
 * @param direction any length
 * @param currentHeading where they walk or look right now
 */
export function findFurthestPlace(
  place: FloorPlace,
  direction: FloorPlace,
  currentHeading: number,
): FloorPlace {
  if (Math.hypot(direction.x, direction.z) < 0.001) return place;
  const heading = Math.atan2(direction.x, direction.z);
  const look = (turn: number) => {
    const ahead = {
      x: Math.sin(heading + (turn * Math.PI) / 180),
      z: Math.cos(heading + (turn * Math.PI) / 180),
    };
    const { distance, obstacle } = walkStraight(place, ahead, furthest);
    const end = {
      x: place.x + ahead.x * distance,
      z: place.z + ahead.z * distance,
    };
    return { distance, obstacle, end };
  };
  const straight = look(0);
  if (straight.distance >= wantedSpace) return straight.end;
  const widestTurn =
    straight.obstacle?.widestTurn ??
    (measureTurnToRailing(straight.end, heading) < straightTowardsRailing
      ? 0
      : widestTurnAtRailing);
  const findTurn = (side: -1 | 1) => {
    for (let turn = turnStep; turn <= widestTurn; turn += turnStep) {
      const { distance, end } = look(turn * side);
      if (distance >= wantedSpace) return { turn, end };
    }
    return undefined;
  };
  // Whoever has decided on a side stays there, instead of changing their mind.
  const currentTurn = findNearestTurn(currentHeading, heading) - heading;
  const [left, right] = [findTurn(1), findTurn(-1)];
  if (left && right) {
    const isLeft =
      Math.abs(currentTurn) > 0.03 && Math.abs(left.turn - right.turn) < 60
        ? currentTurn > 0
        : left.turn < right.turn;
    return isLeft ? left.end : right.end;
  }
  const only = left ?? right;
  if (only) return only.end;
  return straight.distance > 0.05 ? straight.end : place;
}

/** In degrees, 0 if somebody walks straight towards it */
function measureTurnToRailing({ x, z }: FloorPlace, heading: number): number {
  const outwards = Math.atan2(x - floor.x, z - floor.z);
  return (
    (Math.abs(findNearestTurn(outwards, heading) - heading) * 180) / Math.PI
  );
}

/** A little away from everything, where a way can change its direction */
const corners: readonly FloorPlace[] = obstacles
  .flatMap(({ from, to, radius }) =>
    (from === to ? [from] : [from, to]).flatMap((end) =>
      Array.from({ length: 8 }, (_, index) => {
        const angle = (index / 8) * 2 * Math.PI;
        const distance = radius + 0.85;
        return {
          x: end.x + Math.sin(angle) * distance,
          z: end.z + Math.cos(angle) * distance,
        };
      }),
    ),
  )
  .filter((corner) => measureFreeSpace(corner).distance > 0);

/** The next corners of every corner, found once somebody comes past it */
const nextCorners = new Map<FloorPlace, readonly FloorPlace[]>();
function findNextCorners(corner: FloorPlace): readonly FloorPlace[] {
  let found = nextCorners.get(corner);
  if (!found) {
    found = corners.filter(
      (other) => other !== corner && isWayFree(corner, other),
    );
    nextCorners.set(corner, found);
  }
  return found;
}

/**
 * The shortest way around everything, as places that are connected by straight
 * lines, because the hub only knows straight lines.
 *
 * @returns without the start. The last one is as close to the target as possible.
 */
export function findWay(start: FloorPlace, target: FloorPlace): FloorPlace[] {
  const end = keepOnFloor(target);
  if (isWayFree(start, end)) return [end];
  const lengths = new Map([[start, 0]]);
  const previous = new Map<FloorPlace, FloorPlace>();
  const open = new Set([start]);
  const readLength = (place: FloorPlace) => lengths.get(place) ?? Infinity;
  while (open.size > 0) {
    const [current = start] = [...open].sort(
      (first, second) =>
        readLength(first) +
        measureDistance(first, end) -
        readLength(second) -
        measureDistance(second, end),
    );
    if (current === end) return collectWay(end, previous);
    open.delete(current);
    const nextPlaces =
      current === start
        ? corners.filter((corner) => isWayFree(start, corner))
        : findNextCorners(current);
    for (const next of isWayFree(current, end)
      ? [...nextPlaces, end]
      : nextPlaces) {
      const length = readLength(current) + measureDistance(current, next);
      if (length >= readLength(next)) continue;
      lengths.set(next, length);
      previous.set(next, current);
      open.add(next);
    }
  }
  return [start];
}

function collectWay(
  end: FloorPlace,
  previous: ReadonlyMap<FloorPlace, FloorPlace>,
): FloorPlace[] {
  const way = [end];
  let place = previous.get(end);
  // The start is the only one that nothing leads to.
  while (place && previous.has(place)) {
    way.unshift(place);
    place = previous.get(place);
  }
  return way;
}
