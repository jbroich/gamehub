import { expect, test } from "vitest";

import { costumes } from "../../catalog/robot/costumes";
import { buildRobot } from "../../catalog/robot/model";
import {
  assignStagePlaces,
  calculateHallLength,
  findGameInReach,
  keepInHall,
  measureDistance,
  placeGames,
  placeOnStage,
  stage,
  stagePlaceCount,
} from "./hall";
import {
  createPerspective,
  createPlacement,
  createView,
  multiply,
  project,
} from "./matrix";
import {
  accentColors,
  buildMachine,
  buildWalls,
  createMesh,
  numbersPerCorner,
} from "./meshes";
import { findFurthestPlace, Walker } from "./Walker";

const slugs = Array.from({ length: 41 }, (_, index) => `game-${index}`);
const entrance = { x: 0, z: 0 };

test("every game has a machine of its own that players can get to", () => {
  const games = placeGames(slugs);
  const hallLength = calculateHallLength(slugs.length);

  expect(games.map(({ slug }) => slug)).toEqual(slugs);
  for (const game of games) {
    expect(-game.machine.z).toBeLessThan(hallLength);
    const place = keepInHall(game.front, hallLength);
    expect(findGameInReach(games, place)).toBe(game);
    for (const other of games) {
      if (other === game) continue;
      expect(measureDistance(game.machine, other.machine)).toBeGreaterThan(2);
    }
  }
});

test("whoever comes in stands in front of no game", () => {
  expect(findGameInReach(placeGames(slugs), entrance)).toBeUndefined();
});

test("everybody on the stage has a place of their own on it", () => {
  const places = Array.from({ length: stagePlaceCount }, (_, index) =>
    placeOnStage(index),
  );
  expect(new Set(places.map((place) => JSON.stringify(place))).size).toBe(
    stagePlaceCount,
  );
  expect(places[0]).toMatchObject({ x: stage.x, height: 0 });
  for (const place of places) {
    expect(measureDistance(place, stage)).toBeLessThan(stage.radius + 1);
  }
});

test("nobody on the stage moves because of others, and a full one is no problem", () => {
  const before = assignStagePlaces(new Map(), ["ben", "lea", "mia"]);
  const after = assignStagePlaces(before, ["anna", "lea", "mia"]);

  expect(after.get("lea")).toBe(before.get("lea"));
  expect(after.get("mia")).toBe(before.get("mia"));
  expect(after.get("anna")).toBe(before.get("ben"));
  expect(assignStagePlaces(after, slugs).size).toBe(stagePlaceCount);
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
  const hallLength = calculateHallLength(0);
  const forward = findFurthestPlace(entrance, { x: 0, z: -1 }, hallLength);
  expect(forward.x).toBe(0);
  expect(keepInHall(forward, hallLength)).toEqual(forward);
  expect(-forward.z).toBeGreaterThan(20);

  const right = findFurthestPlace(entrance, { x: 1, z: 0 }, hallLength);
  const along = findFurthestPlace(right, { x: 1, z: -1 }, hallLength);
  expect(along.x).toBeCloseTo(right.x);
  expect(along.z).toBeCloseTo(forward.z);

  // Into the corner, and nowhere else from there
  expect(findFurthestPlace(along, { x: 1, z: -1 }, hallLength)).toBe(along);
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

  const shifted = multiply(createPerspective(1, 1.5, 0.1, 100, 0.4), view);
  expect(project(shifted, [1, 1, -2])?.y).toBeCloseTo(0.4);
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
    ...accentColors.map(buildMachine),
    buildWalls(30),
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
