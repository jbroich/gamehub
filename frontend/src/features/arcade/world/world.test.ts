import { expect, test } from "vitest";

import { costumes } from "../../catalog/robot/costumes";
import { buildRobot } from "../../catalog/robot/model";
import {
  assignPlaces,
  desk,
  findOnMonitor,
  findSpotInReach,
  floor,
  getSpotFront,
  keepInHall,
  measureDistance,
  monitor,
  placeOnMonitor,
  placeOnStage,
  portals,
  stage,
  stagePlaceCount,
  type Spot,
} from "./hall";
import {
  createPerspective,
  createPlacement,
  createView,
  mirror,
  multiply,
  project,
} from "./matrix";
import {
  buildDesk,
  buildGround,
  buildHalo,
  buildMonitorFrame,
  buildPedestal,
  buildPillar,
  buildPortal,
  buildRoof,
  createMesh,
  numbersPerCorner,
} from "./meshes";
import { findGameOnPicture, findStrip } from "./MonitorPicture";
import { findFurthestPlace, Walker } from "./Walker";

const entrance = { x: 0, z: 0 };
const allPortals = portals.map((_, index) => index);
const spots: Spot[] = ["MONITOR", ...allPortals];

test("players can get to the monitor and to every portal", () => {
  for (const spot of spots) {
    const front = getSpotFront(spot) ?? entrance;
    expect(keepInHall(front)).toEqual(front);
    expect(findSpotInReach(front, allPortals)).toBe(spot);
    expect(measureDistance(front, floor)).toBeLessThan(floor.radius);
  }
  expect(getSpotFront(portals.length)).toBeUndefined();
});

test("whoever comes in stands in front of nothing", () => {
  expect(findSpotInReach(entrance, allPortals)).toBeUndefined();
});

test("a portal that leads nowhere is not in reach", () => {
  const front = getSpotFront(0) ?? entrance;
  expect(findSpotInReach(front, [1, 2])).toBeUndefined();
});

test("nobody can walk behind the desk or through a portal", () => {
  expect(keepInHall({ x: 0, z: -100 }).z).toBeGreaterThan(desk.z);
  for (const { place } of portals) {
    expect(measureDistance(keepInHall(place), place)).toBeGreaterThan(1);
  }
});

test("whoever points at the monitor hits the place they see there", () => {
  const eye = [3, 2, -5] as const;
  for (const [alongWidth, alongHeight] of [
    [0.5, 0.5],
    [0.02, 0.9],
    [0.97, 0.1],
  ] as const) {
    const [x, y, z] = placeOnMonitor(alongWidth, alongHeight);
    const found = findOnMonitor(eye, [x - eye[0], y - eye[1], z - eye[2]]);
    expect(found?.alongWidth).toBeCloseTo(alongWidth);
    expect(found?.alongHeight).toBeCloseTo(alongHeight);
  }
  expect(findOnMonitor(eye, [0, 0, 1])).toBeUndefined();
  expect(findOnMonitor(eye, [0, -1, -1])).toBeUndefined();
  expect(findOnMonitor(eye, [0, 1, 0])).toBeUndefined();
  expect(placeOnMonitor(0.5, 0)).toEqual([0, monitor.bottom, monitor.z]);
});

test("the strip on the monitor shows the games around the chosen one", () => {
  expect(findStrip(500, 250)).toEqual([247, 254]);
  expect(findStrip(500, 0)).toEqual([0, 7]);
  expect(findStrip(500, 499)).toEqual([493, 500]);
  expect(findStrip(3, 2)).toEqual([0, 3]);
  expect(findStrip(0, 0)).toEqual([0, 0]);
});

test("every game in the strip can be pointed at", () => {
  const findAt = (alongWidth: number, alongHeight = 0.15) =>
    findGameOnPicture(500, 250, { alongWidth, alongHeight });

  expect(findAt(0.1)).toBe(247);
  expect(findAt(0.5)).toBe(250);
  expect(findAt(0.9)).toBe(253);
  // Above the strip, and next to it
  expect(findAt(0.5, 0.6)).toBeUndefined();
  expect(findAt(0.01)).toBeUndefined();
  // Fewer games than there are places
  expect(
    findGameOnPicture(2, 0, { alongWidth: 0.9, alongHeight: 0.15 }),
  ).toBeUndefined();
});

test("everybody on the stage has a place of their own on it", () => {
  const places = Array.from({ length: stagePlaceCount }, (_, index) =>
    placeOnStage(index),
  );
  expect(new Set(places.map((place) => JSON.stringify(place))).size).toBe(
    stagePlaceCount,
  );
  expect(places[0]).toMatchObject({ x: stage.x });
  for (const place of places) {
    expect(measureDistance(place, stage)).toBeLessThan(stage.radius + 1);
  }
});

test("nobody moves because of others, and too many are no problem", () => {
  const before = assignPlaces(new Map(), ["ben", "lea", "mia"], 4);
  const after = assignPlaces(before, ["anna", "lea", "mia"], 4);

  expect(after.get("lea")).toBe(before.get("lea"));
  expect(after.get("mia")).toBe(before.get("mia"));
  expect(after.get("anna")).toBe(before.get("ben"));
  const many = Array.from({ length: 30 }, (_, index) => `player-${index}`);
  expect(assignPlaces(after, [...many, "lea"], 4).size).toBe(4);
  expect(assignPlaces(after, [...many, "lea"], 4).has("lea")).toBe(true);
});

test("a walk is straight, ends at the target and looks there", () => {
  const walker = new Walker(entrance);
  walker.walkTo({ x: 3, z: -4 });

  walker.move(0.5, 5);
  expect(walker.place.x).toBeCloseTo(1.5);
  expect(walker.place.z).toBeCloseTo(-2);
  walker.move(10, 5);

  expect(walker.place).toEqual({ x: 3, z: -4 });
  expect(walker.isWalking).toBe(false);
  expect(Math.sin(walker.heading)).toBeCloseTo(0.6);
  expect(Math.cos(walker.heading)).toBeCloseTo(-0.8);
});

test("whoever is behind what the hub knows arrives at the same time", () => {
  const walker = new Walker({ x: 0, z: 0 });
  walker.follow({ x: 0, z: -2 }, { x: 0, z: -10 });
  expect(walker.place).toEqual({ x: 0, z: 0 });

  // From -2, the way takes two seconds.
  walker.move(1.9, 4);
  expect(walker.isWalking).toBe(true);
  walker.move(0.11, 4);
  expect(walker.isWalking).toBe(false);
});

test("whoever is somewhere else entirely does not walk there", () => {
  const walker = new Walker({ x: 0, z: 0 });
  walker.follow({ x: 0, z: -20 }, { x: 0, z: -20 });
  expect(walker.place).toEqual({ x: 0, z: -20 });
});

test("keys lead to the wall and along it", () => {
  const forward = findFurthestPlace(entrance, { x: 0, z: -1 });
  expect(forward.x).toBe(0);
  expect(keepInHall(forward)).toEqual(forward);
  expect(-forward.z).toBeGreaterThan(20);

  const right = findFurthestPlace(entrance, { x: 1, z: 0 });
  const along = findFurthestPlace(right, { x: 1, z: -1 });
  expect(along.x).toBeCloseTo(right.x);
  expect(along.z).toBeCloseTo(forward.z);

  // Into the corner, and nowhere else from there
  expect(findFurthestPlace(along, { x: 1, z: -1 })).toBe(along);
});

test("the camera sees its target in the middle and nothing behind it", () => {
  const eye = [4, 5, 6] as const;
  const view = createView(eye, [1, 1, -2]);
  const camera = multiply(createPerspective(1, 1.5, 0.1, 100), view);

  const middle = project(camera, [1, 1, -2]);
  expect(middle?.x).toBeCloseTo(0);
  expect(middle?.y).toBeCloseTo(0);
  expect(middle?.distance).toBeCloseTo(Math.hypot(3, 4, 8));
  expect(project(camera, [1, 2, -2])?.y).toBeGreaterThan(0);
  expect(project(camera, [7, 9, 14])).toBeUndefined();

  const shifted = multiply(
    createPerspective(1, 1.5, 0.1, 100, [0.2, 0.4]),
    view,
  );
  expect(project(shifted, [1, 1, -2])?.x).toBeCloseTo(0.2);
  expect(project(shifted, [1, 1, -2])?.y).toBeCloseTo(0.4);

  // Like in the floor, everything is as far below it as it is above.
  expect(project(mirror(camera), [1, -1, -2])).toEqual(
    project(camera, [1, 1, -2]),
  );
});

test("something in the world looks where its heading says", () => {
  const placement = createPlacement([5, 1, -3], {
    heading: Math.PI / 2,
    size: 2,
  });
  // The third column is where the front goes to.
  const [x, y, z] = placement.slice(8, 11);
  expect(x).toBeCloseTo(2);
  expect(y).toBeCloseTo(0);
  expect(z).toBeCloseTo(0);
  expect([...placement.slice(12, 15)]).toEqual([5, 1, -3]);
});

test("everything can be stored on the graphics card", () => {
  const pictures = Object.keys(costumes) as (keyof typeof costumes)[];
  const models = [
    ...pictures.map((picture) => buildRobot(picture, 0.5)),
    buildDesk(),
    buildGround(),
    buildHalo(4, 0xffffff),
    buildMonitorFrame(),
    buildPedestal(),
    buildPillar(),
    buildPortal(),
    buildRoof(),
  ];
  for (const model of models) {
    const { corners, order } = createMesh(model);
    expect(corners.every(Number.isFinite)).toBe(true);
    const count = corners.length / numbersPerCorner;
    expect(order.length).toBe(model.triangles.length * 3);
    expect(order.every((index) => index < count)).toBe(true);
  }
});

test("a robot for the arcade has far fewer corners, but is as large", () => {
  const measure = (fineness: number) => {
    const { vertices } = buildRobot("PICTURE_KING", fineness);
    const heights = vertices.map(({ y }) => y);
    return {
      count: vertices.length,
      height: Math.max(...heights) - Math.min(...heights),
    };
  };
  const [large, small] = [measure(1), measure(0.5)];
  expect(small.count).toBeLessThan(large.count / 2);
  expect(small.height).toBeCloseTo(large.height, 1);
});
