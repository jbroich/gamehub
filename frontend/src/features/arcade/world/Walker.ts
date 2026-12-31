import { measureDistance, type FloorPlace } from "./hall";

const turnsPerSecond = 14;
/** Further away, somebody has not walked there, but come in again. */
const longestCorrection = 9;

/** The same direction, but at most half a turn away from the other one. */
export function findNearestTurn(heading: number, from: number): number {
  const fullTurn = 2 * Math.PI;
  const difference = (heading - from) % fullTurn;
  if (difference > Math.PI) return from + difference - fullTurn;
  if (difference < -Math.PI) return from + difference + fullTurn;
  return from + difference;
}

/** Somebody who walks through the arcade, on straight lines. */
export class Walker {
  place: FloorPlace;
  /** The end of the line they are on */
  target: FloorPlace;
  /** Where they go from there */
  private nextTargets: readonly FloorPlace[] = [];
  /** Compared to the walking speed of everybody. */
  private pace = 1;
  /** Where they turn to, which takes a moment */
  wantedHeading: number;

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

  /** Where they stop in the end */
  get destination(): FloorPlace {
    return this.nextTargets.at(-1) ?? this.target;
  }

  walkAlong([target = this.place, ...nextTargets]: readonly FloorPlace[]) {
    this.walkTo(target);
    this.nextTargets = nextTargets;
  }

  walkTo(target: FloorPlace) {
    this.nextTargets = [];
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
    let step = seconds * walkingSpeed * this.pace;
    let distance = measureDistance(this.place, this.target);
    while (step >= distance && this.nextTargets.length > 0) {
      step -= distance;
      this.place = this.target;
      this.walkAlong(this.nextTargets);
      distance = measureDistance(this.place, this.target);
    }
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
