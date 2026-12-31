import { keepInHall, measureDistance, type FloorPlace } from "./hall";

const turnsPerSecond = 10;
/** Further away, somebody has not walked there, but come in again. */
const longestCorrection = 6;

/** The same direction, but at most half a turn away from the other one. */
function findNearestTurn(heading: number, from: number): number {
  const fullTurn = 2 * Math.PI;
  const difference = (heading - from) % fullTurn;
  if (difference > Math.PI) return from + difference - fullTurn;
  if (difference < -Math.PI) return from + difference + fullTurn;
  return from + difference;
}

/** Somebody who walks through the arcade, always straight to a target. */
export class Walker {
  place: FloorPlace;
  target: FloorPlace;
  /** Compared to the walking speed of everybody. */
  private pace = 1;
  private wantedHeading: number;

  constructor(
    place: FloorPlace,
    public heading = Math.PI,
  ) {
    this.place = place;
    this.target = place;
    this.wantedHeading = heading;
  }

  get isWalking(): boolean {
    return measureDistance(this.place, this.target) > 0.001;
  }

  walkTo(target: FloorPlace) {
    this.target = target;
    this.pace = 1;
    this.lookTowards(target);
  }

  lookTowards({ x, z }: FloorPlace) {
    if (measureDistance(this.place, { x, z }) < 0.001) return;
    this.wantedHeading = Math.atan2(x - this.place.x, z - this.place.z);
  }

  /**
   * What the hub knows arrives a little late. Instead of jumping, whoever is
   * behind walks faster and arrives at the same time.
   *
   * @param place where the hub thinks they are right now
   */
  follow(place: FloorPlace, target: FloorPlace) {
    if (measureDistance(this.place, place) > longestCorrection) {
      this.place = place;
    }
    this.walkTo(target);
    const expectedDistance = measureDistance(place, target);
    if (expectedDistance < 0.5) return;
    const pace = measureDistance(this.place, target) / expectedDistance;
    this.pace = Math.max(0.5, Math.min(2, pace));
  }

  /** @param walkingSpeed in meters per second */
  move(seconds: number, walkingSpeed: number) {
    const distance = measureDistance(this.place, this.target);
    const step = seconds * walkingSpeed * this.pace;
    if (step >= distance) this.place = this.target;
    else {
      const progress = step / distance;
      this.place = {
        x: this.place.x + (this.target.x - this.place.x) * progress,
        z: this.place.z + (this.target.z - this.place.z) * progress,
      };
    }
    const turn = findNearestTurn(this.wantedHeading, this.heading);
    this.heading +=
      (turn - this.heading) * Math.min(1, seconds * turnsPerSecond);
  }
}

/**
 * How far somebody gets in a direction, so that the others learn where they
 * walk before they stop. Along a wall if there is one.
 *
 * @param direction any length
 */
export function findFurthestPlace(
  place: FloorPlace,
  direction: FloorPlace,
  hallLength: number,
): FloorPlace {
  const isBlocked = (axis: "x" | "z") => {
    const next = { ...place, [axis]: place[axis] + Math.sign(direction[axis]) };
    return Math.abs(keepInHall(next, hallLength)[axis] - place[axis]) < 0.001;
  };
  const x = isBlocked("x") ? 0 : direction.x;
  const z = isBlocked("z") ? 0 : direction.z;
  if (Math.hypot(x, z) < 0.001) return place;
  const reachable = keepInHall(
    { x: place.x + Math.sign(x) * 1000, z: place.z + Math.sign(z) * 1000 },
    hallLength,
  );
  const length = Math.min(
    x === 0 ? Infinity : (reachable.x - place.x) / x,
    z === 0 ? Infinity : (reachable.z - place.z) / z,
  );
  return { x: place.x + x * length, z: place.z + z * length };
}
