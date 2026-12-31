import type {
  ArcadeRenderer,
  PlacedModel,
  StoredModel,
} from "./ArcadeRenderer";
import {
  buildAirship,
  buildDistrict,
  buildRail,
  buildShuttle,
  buildTower,
  buildWagon,
  cityFoot,
  railRadius,
  towerKindCount,
} from "./cityModels";
import { floor } from "./hall";
import { createPlacement, type Vector } from "./matrix";

/** Around the platform, seen from its middle. 0 is behind the monitor. */
const towerPlaces = [
  // In front of whoever enters, with free sky between them
  { angle: 0.56, distance: 128, kind: 2, size: 1.05 },
  { angle: -0.54, distance: 138, kind: 0, size: 1.1 },
  { angle: -0.76, distance: 150, kind: 3, size: 1.1 },
  { angle: 0.86, distance: 150, kind: 4, size: 1.1 },
  { angle: 0.34, distance: 235, kind: 1, size: 1.4 },
  { angle: -0.3, distance: 250, kind: 4, size: 1.5 },
  { angle: 0.06, distance: 300, kind: 0, size: 1.9 },
  { angle: -0.98, distance: 240, kind: 1, size: 1.4 },
  { angle: 1.12, distance: 220, kind: 3, size: 1.4 },
  // At the sides and behind the entrance
  { angle: -1.4, distance: 135, kind: 4, size: 1 },
  { angle: 1.5, distance: 145, kind: 0, size: 1.1 },
  { angle: -1.85, distance: 170, kind: 2, size: 1.2 },
  { angle: 2.05, distance: 160, kind: 1, size: 1.1 },
  { angle: -2.4, distance: 190, kind: 0, size: 1.3 },
  { angle: 2.7, distance: 180, kind: 3, size: 1.2 },
  { angle: -2.95, distance: 230, kind: 4, size: 1.4 },
] as const;
const districtPlaces = [
  // Above the gates, so that whoever enters sees them
  { angle: -0.5, distance: 74, height: 19, size: 1.15 },
  { angle: 0.44, distance: 88, height: 24, size: 1.2 },
  { angle: -0.8, distance: 62, height: 12, size: 0.8 },
  { angle: 0.86, distance: 60, height: 14, size: 0.95 },
  { angle: -1.42, distance: 62, height: 2, size: 1 },
  { angle: 1.5, distance: 66, height: 6, size: 1.1 },
  { angle: 2.6, distance: 70, height: 4, size: 1.1 },
  { angle: -2.5, distance: 72, height: 8, size: 1.2 },
] as const;
const railHeight = 1.5;
const wagonCount = 6;
const wagonLength = 5.9;
const trainSpeed = 11;
interface Flight {
  distance: number;
  height: number;
  /** In radians per second */
  speed: number;
  start: number;
  size: number;
}

/** Circles around the platform. A speed below 0 leads the other way. */
const flights: readonly Flight[] = [
  { distance: 58, height: 17, speed: 0.09, start: 0.4, size: 1 },
  { distance: 58, height: 17, speed: 0.09, start: 0.75, size: 1 },
  { distance: 74, height: 25, speed: -0.06, start: 2.8, size: 1.2 },
  { distance: 74, height: 25, speed: -0.06, start: 3.5, size: 1.2 },
  { distance: 47, height: 11, speed: -0.11, start: 5, size: 0.9 },
  { distance: 86, height: 31, speed: 0.05, start: 5.6, size: 1.4 },
  { distance: 86, height: 13, speed: 0.055, start: 3.1, size: 1.3 },
  { distance: 66, height: 21, speed: -0.08, start: 0.2, size: 1.1 },
];
const airshipFlight: Flight = {
  distance: 78,
  height: 27,
  speed: 0.012,
  start: 0.36,
  size: 1,
};

const placeAround = (
  angle: number,
  distance: number,
  height: number,
): Vector => [
  floor.x + Math.sin(angle) * distance,
  height,
  floor.z - Math.cos(angle) * distance,
];

/** Everything around the platform: towers, small islands and traffic. */
export class City {
  private readonly buildings: PlacedModel[];
  private readonly districts: StoredModel[];
  private readonly wagons: readonly [StoredModel, StoredModel];
  private readonly shuttles: StoredModel[];
  private readonly airship: StoredModel;

  constructor(renderer: ArcadeRenderer) {
    const towers = Array.from({ length: towerKindCount }, (_, kind) =>
      renderer.storeModel(buildTower(kind)),
    );
    this.buildings = towerPlaces.flatMap(({ angle, distance, kind, size }) => {
      const model = towers[kind];
      if (!model) return [];
      const place = placeAround(angle, distance, cityFoot);
      // They look at the platform.
      return [
        { model, placement: createPlacement(place, { heading: -angle, size }) },
      ];
    });
    this.buildings.push({
      model: renderer.storeModel(buildRail()),
      placement: createPlacement([floor.x, railHeight, floor.z]),
    });
    this.districts = [0, 1].map((seed) =>
      renderer.storeModel(buildDistrict(seed)),
    );
    this.wagons = [
      renderer.storeModel(buildWagon(false)),
      renderer.storeModel(buildWagon(true)),
    ];
    this.shuttles = [0, 1, 2, 3].map((seed) =>
      renderer.storeModel(buildShuttle(seed)),
    );
    this.airship = renderer.storeModel(buildAirship());
  }

  /** @param seconds always 0 for whoever wants less motion */
  place(seconds: number): PlacedModel[] {
    return [
      ...this.buildings,
      ...this.placeDistricts(seconds),
      ...this.placeTrain(seconds),
      ...this.placeFlights(seconds),
    ];
  }

  private placeDistricts(seconds: number): PlacedModel[] {
    return districtPlaces.flatMap(
      ({ angle, distance, height, size }, index) => {
        const model = this.districts[index % this.districts.length];
        if (!model) return [];
        const lift = Math.sin(seconds * 0.4 + index * 2.1) * 0.35;
        const placement = createPlacement(
          placeAround(angle, distance, height + lift),
          { heading: index * 1.9, size },
        );
        return [{ model, placement }];
      },
    );
  }

  private placeTrain(seconds: number): PlacedModel[] {
    return Array.from({ length: wagonCount }, (_, index) => {
      const angle =
        -0.35 + (seconds * trainSpeed - index * wagonLength) / railRadius;
      const [middle, first] = this.wagons;
      return {
        model: index === 0 ? first : middle,
        placement: createPlacement(
          placeAround(angle, railRadius, railHeight + 0.2),
          { heading: -angle },
        ),
      };
    });
  }

  private placeFlights(seconds: number): PlacedModel[] {
    const fly = (
      model: StoredModel,
      { distance, height, speed, start, size }: Flight,
      swing: number,
    ): PlacedModel => {
      const angle = start + seconds * speed;
      const lift = Math.sin(seconds * 0.7 + start * 5) * swing;
      return {
        model,
        placement: createPlacement(
          placeAround(angle, distance, height + lift),
          {
            heading: -angle + (speed < 0 ? Math.PI : 0),
            size,
          },
        ),
      };
    };
    return [
      ...flights.flatMap((flight, index) => {
        const model = this.shuttles[index % this.shuttles.length];
        return model ? [fly(model, flight, 0.5)] : [];
      }),
      fly(this.airship, airshipFlight, 0.8),
    ];
  }
}
