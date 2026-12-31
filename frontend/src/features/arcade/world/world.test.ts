import { expect, test } from "vitest";

import { costumes } from "../../catalog/robot/costumes";
import { buildRobot } from "../../catalog/robot/model";
import {
  assignPlaces,
  desk,
  findOnMonitor,
  findSpotInReach,
  type FloorPlace,
  floor,
  getSpotFront,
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
  createFrustum,
  createTurn,
  createView,
  isInFrustum,
  type Vector,
  multiply,
  project,
} from "./matrix";
import { sortByDistance } from "./ArcadeRenderer";
import {
  buildAirship,
  buildDistrict,
  buildRail,
  buildShuttle,
  buildTower,
  buildWagon,
  towerKindCount,
} from "./cityModels";
import { Construction } from "./Construction";
import { createMesh, numbersPerCorner } from "./mesh";
import { buildMonitorFrame } from "./monitorFrame";
import {
  buildDesk,
  buildGround,
  buildLantern,
  buildPedestal,
  buildPlanter,
  buildStage,
  buildTree,
} from "./platform";
import { buildPortal, buildPortalRing } from "./portalGate";
import { findGameOnPicture, findStrip } from "./MonitorPicture";
import { buildEyes, buildMouth } from "./AnimatedRobot";
import { Particles } from "./Particles";
import { RobotMotion } from "./RobotMotion";
import { qualities } from "./ArcadeRenderer";
import { SpeedCheck } from "./SpeedCheck";
import { keepOnFloor, measureCameraSpace, measureFreeSpace } from "./obstacles";
import { Walker } from "./Walker";
import { findFurthestPlace, findWay } from "./ways";

const entrance = { x: 0, z: 0 };
const allPortals = portals.map((_, index) => index);
const spots: Spot[] = ["MONITOR", ...allPortals];

test("players can get to the monitor and to every portal", () => {
  for (const spot of spots) {
    const front = getSpotFront(spot) ?? entrance;
    expect(keepOnFloor(front)).toEqual(front);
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

/** Evenly all over the floor, and a little beyond it */
const floorPlaces = Array.from({ length: 700 }, (_, index) => {
  const distance = Math.sqrt(index / 700) * (floor.radius + 2);
  return {
    x: floor.x + Math.sin(index * 2.4) * distance,
    z: floor.z + Math.cos(index * 2.4) * distance,
  };
});

test("nobody stands in something or off the floor", () => {
  for (const place of floorPlaces) {
    const kept = keepOnFloor(place);
    expect(measureFreeSpace(kept).distance).toBeGreaterThanOrEqual(-0.001);
    if (measureFreeSpace(place).distance >= 0) expect(kept).toBe(place);
  }
  for (const { place } of portals) {
    expect(measureDistance(keepOnFloor(place), place)).toBeGreaterThan(1);
  }
});

test("players can use nearly the whole floor", () => {
  const onFloor = floorPlaces.filter(
    (place) => measureDistance(place, floor) < floor.radius,
  );
  const free = onFloor.filter((place) => measureFreeSpace(place).distance >= 0);
  expect(free.length / onFloor.length).toBeGreaterThan(0.6);
  // Behind the monitor, behind a gate and behind the entrance
  for (const place of [
    { x: 0, z: -37 },
    { x: 18, z: -11 },
    { x: 0, z: 11 },
  ]) {
    expect(keepOnFloor(place)).toBe(place);
  }
});

test("there is a way to everywhere, and it leads through nothing", () => {
  for (const place of floorPlaces.filter((_, index) => index % 7 === 0)) {
    const way = findWay(entrance, place);
    expect(way.at(-1)).toEqual(keepOnFloor(place));
    let start = entrance;
    for (const end of way) {
      for (let share = 0; share <= 1; share += 0.02) {
        const { distance } = measureFreeSpace({
          x: start.x + (end.x - start.x) * share,
          z: start.z + (end.z - start.z) * share,
        });
        expect(distance).toBeGreaterThan(-0.01);
      }
      start = end;
    }
  }
});

test("the camera comes closer before a wall is in between", () => {
  const inFront = { x: 0, z: -37 };
  // Behind the monitor, and the camera would be in front of it.
  expect(measureCameraSpace(inFront, { x: 0, z: 1 }, 7.4)).toBeLessThan(4);
  expect(measureCameraSpace(inFront, { x: 0, z: -1 }, 7.4)).toBe(7.4);
  expect(measureCameraSpace(entrance, { x: 0, z: 1 }, 7.4)).toBe(7.4);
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

test("whoever has a way of several parts walks it without a pause", () => {
  const walker = new Walker({ x: 0, z: 0 });
  walker.walkAlong([
    { x: 3, z: 0 },
    { x: 3, z: 4 },
  ]);
  expect(walker.destination).toEqual({ x: 3, z: 4 });
  expect(walker.target).toEqual({ x: 3, z: 0 });
  walker.move(1, 5);
  expect(walker.place.x).toBeCloseTo(3);
  expect(walker.place.z).toBeCloseTo(2);
  walker.move(1, 5);
  expect(walker.place).toEqual({ x: 3, z: 4 });
  expect(walker.isWalking).toBe(false);
});

/** Holds a key for a while, like somebody who does not look where they walk. */
function holdKey(
  start: FloorPlace,
  direction: FloorPlace,
  seconds: number,
  picturesPerSecond = 60,
) {
  const walker = new Walker(start);
  for (let picture = 0; picture < seconds * picturesPerSecond; picture++) {
    walker.walkTo(
      findFurthestPlace(walker.place, direction, walker.wantedHeading),
    );
    walker.move(1 / picturesPerSecond, 9);
    const { distance } = measureFreeSpace(walker.place);
    expect(distance).toBeGreaterThan(-0.05);
  }
  return walker;
}

test("keys lead past the stage, also on slow devices", () => {
  for (const picturesPerSecond of [60, 30, 10]) {
    for (let x = -3; x <= 3; x += 0.25) {
      const start = { x, z: 0 };
      const { place } = holdKey(start, { x: 0, z: -1 }, 5, picturesPerSecond);
      expect(place.z).toBeLessThan(desk.z);
    }
  }
});

test("keys lead to the railing and stop there", () => {
  const walker = holdKey(entrance, { x: 0, z: 1 }, 4);
  expect(walker.place.z).toBeGreaterThan(floor.z + floor.radius - 2);
  expect(walker.isWalking).toBe(false);
});

test("keys lead to a portal and stop in front of it", () => {
  for (const [index, { place, front }] of portals.entries()) {
    const start = { x: front.x * 0.8, z: front.z };
    const towards = { x: place.x - start.x, z: place.z - start.z };
    const walker = holdKey(start, towards, 2);
    expect(findSpotInReach(walker.place, allPortals)).toBe(index);
  }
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
    buildLantern(),
    buildMonitorFrame(),
    buildPedestal(),
    buildStage(),
    ...[0, 1, 2, 3, 4, 5].flatMap((seed) => [
      buildPlanter(seed),
      buildPortal(seed),
      buildPortalRing(seed),
      buildTree(seed),
    ]),
    ...Array.from({ length: towerKindCount }, (_, kind) => buildTower(kind)),
    ...[0, 1, 2, 3].map(buildShuttle),
    buildDistrict(0),
    buildDistrict(1),
    buildRail(),
    buildWagon(true),
    buildWagon(false),
    buildAirship(),
    ...(["HAPPY", "WIDE", "CLOSED", "SQUINTING"] as const).map((eyes) =>
      buildEyes(eyes, 0x88ecff),
    ),
    ...(["GRINNING", "OPEN", "SMALL"] as const).map((mouth) =>
      buildMouth(mouth, 0x88ecff),
    ),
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

test("a part of a robot turns around its own joint", () => {
  const shoulder = [0.5, -0.7, 0] as const;
  const read = (turn: readonly [number, number, number]) => {
    const placement = createTurn(shoulder, turn, [1, 2, 1], [0, 3, 0]);
    const move = (x: number, y: number, z: number) =>
      [0, 1, 2].map(
        (row) =>
          (placement[row] ?? 0) * x +
          (placement[4 + row] ?? 0) * y +
          (placement[8 + row] ?? 0) * z +
          (placement[12 + row] ?? 0),
      );
    return { joint: move(...shoulder), hand: move(0.5, -1.2, 0) };
  };

  // Twice as long, and lifted to the side
  const { joint, hand } = read([0, 0, Math.PI / 2]);
  expect(joint.map((place) => place.toFixed(3))).toEqual([
    "0.500",
    "2.300",
    "0.000",
  ]);
  expect(hand[0]).toBeCloseTo(1.5);
  expect(hand[1]).toBeCloseTo(2.3);
  // Forward
  expect(read([-Math.PI / 2, 0, 0]).hand[2]).toBeCloseTo(1);
});

const standing = { isWalking: false, friend: undefined };
const move = (
  motion: RobotMotion,
  seconds: number,
  surroundings = standing,
) => {
  let highest = 0;
  for (let step = 0; step < seconds * 60; step++) {
    motion.move(1 / 60, surroundings);
    highest = Math.max(highest, motion.currentHeight);
  }
  return highest;
};

test("a robot jumps, once more in the air, and lands again", () => {
  const motion = new RobotMotion(false, () => 0.5);
  expect(motion.makeGesture("JUMP")).toBe(true);
  const single = move(motion, 2);
  expect(single).toBeGreaterThan(1);
  expect(motion.isInAir).toBe(false);
  expect(motion.currentHeight).toBe(0);
  expect(motion.takeEvents()).toEqual(["JUMPED", "LANDED"]);

  motion.makeGesture("JUMP");
  move(motion, 0.35);
  expect(motion.makeGesture("JUMP")).toBe(true);
  expect(motion.makeGesture("JUMP")).toBe(false);
  expect(move(motion, 2)).toBeGreaterThan(single * 1.6);
  expect(motion.makeGesture("JUMP")).toBe(true);
});

test("slow devices show the same jump as fast ones", () => {
  const findHeight = (picturesPerSecond: number) => {
    const motion = new RobotMotion(false, () => 0.5);
    motion.makeGesture("JUMP");
    for (let picture = 0; picture < picturesPerSecond * 0.4; picture++) {
      motion.move(1 / picturesPerSecond, standing);
    }
    return motion.currentHeight;
  };
  expect(findHeight(120)).toBeGreaterThan(1);
  expect(findHeight(10)).toBeCloseTo(findHeight(120), 1);
});

test("a long pause does not throw a robot through the floor", () => {
  const motion = new RobotMotion(false, () => 0.5);
  motion.makeGesture("JUMP");
  motion.move(5, standing);
  const { height, stretch } = motion.describePose();
  expect(height).toBeGreaterThanOrEqual(0);
  expect(height).toBeLessThan(0.1);
  expect(Math.abs(stretch)).toBeLessThan(0.5);
});

test("the face shows what a robot feels", () => {
  const motion = new RobotMotion(false, () => 0.5);
  const getFace = () => {
    const { eyes, mouth } = motion.describePose();
    return `${eyes} ${mouth}`;
  };
  move(motion, 1);
  expect(getFace()).toBe("OWN OWN");

  motion.makeGesture("LAUGH");
  move(motion, 0.5);
  expect(getFace()).toBe("SQUINTING GRINNING");
  move(motion, 2);

  motion.makeGesture("JUMP");
  move(motion, 0.1);
  expect(getFace()).toBe("HAPPY GRINNING");
  move(motion, 0.5);
  expect(getFace()).toBe("WIDE OPEN");
  move(motion, 1);
  expect(motion.isInAir).toBe(false);
});

test("whoever wants less motion sees robots that only do what they are told", () => {
  const motion = new RobotMotion(true, () => 0.5);
  for (let second = 0; second < 20; second++) {
    move(motion, 1);
    const { height, spin, head } = motion.describePose();
    expect([height, spin, head.turnY, head.turnZ]).toEqual([0, 0, 0, 0]);
  }
  motion.makeGesture("JUMP");
  expect(move(motion, 1)).toBeGreaterThan(1);
});

test("smoke disappears, and there is never too much of it", () => {
  const particles = new Particles();
  for (let count = 0; count < 100; count++) particles.addRing([0, 0, 0], 12, 3);
  const { numbers, count } = particles.describe();
  expect(count * 8).toBeLessThanOrEqual(numbers.length);
  particles.move(0.1);
  expect(particles.describe().count).toBeGreaterThan(0);
  particles.move(2);
  expect(particles.describe().count).toBe(0);
});

const countComplaints = (pictures: readonly number[]) => {
  const speedCheck = new SpeedCheck();
  return pictures.filter((seconds) => speedCheck.isTooSlow(seconds, 0.026))
    .length;
};

test("the slower a device is, the sooner its pictures get simpler", () => {
  expect(countComplaints(Array<number>(600).fill(1 / 60))).toBe(0);
  expect(countComplaints(Array<number>(45).fill(1 / 30))).toBe(1);
  // One picture per second is not a pause, but a very slow device.
  expect(countComplaints(Array<number>(8).fill(1))).toBeGreaterThanOrEqual(3);
});

test("a page that was in the background is not slow", () => {
  const second = Array<number>(60).fill(1 / 60);
  expect(countComplaints([...second, 30, ...second, 5, ...second])).toBe(0);
});

test("only devices without a graphics card get the simplest picture", () => {
  const findLevel = (seconds: number) => {
    const speedCheck = new SpeedCheck();
    let level = qualities.length - 1;
    for (let picture = 0; picture < 600; picture++) {
      const { slowestPicture } = qualities[level] ?? qualities[0];
      if (speedCheck.isTooSlow(seconds, slowestPicture)) level--;
    }
    return level;
  };
  expect(findLevel(1 / 60)).toBe(qualities.length - 1);
  expect(findLevel(1 / 30)).toBe(1);
  expect(findLevel(1 / 4)).toBe(0);
  expect(findLevel(1)).toBe(0);
});

const readPlaces = ({ vertices }: Construction) =>
  vertices.map(({ x, y, z, normalX, normalY, normalZ }) => ({
    place: [x, y, z] as const,
    normal: [normalX, normalY, normalZ] as const,
  }));

test("everything with hard edges is lit from outside", () => {
  const build = (add: (shapes: Construction) => void) => {
    const shapes = new Construction();
    add(shapes);
    return shapes;
  };
  for (const shapes of [
    build((shapes) => shapes.addBlock([0, 0, 0], [1, 2, 3], 0, { bevel: 0.3 })),
    build((shapes) =>
      shapes.addProfile(
        [
          [0, -1],
          [1, -0.5],
          [1, 0.5],
          [0, 1],
        ],
        0,
        { sides: 8 },
      ),
    ),
    build((shapes) =>
      shapes.addSlab(
        [
          [-1, -1],
          [1, -1],
          [0, 1],
        ],
        0.2,
        0,
      ),
    ),
  ]) {
    for (const { place, normal } of readPlaces(shapes)) {
      expect(Math.hypot(...normal)).toBeCloseTo(1);
      const outwards =
        place[0] * normal[0] + place[1] * normal[1] + place[2] * normal[2];
      expect(outwards).toBeGreaterThan(0);
    }
  }
});

test("every triangle is counterclockwise from outside", () => {
  const { corners, order } = createMesh(buildPortal(0));
  const read = (index: number, offset: number) => {
    const start = (order[index] ?? 0) * numbersPerCorner + offset;
    return [
      corners[start] ?? 0,
      corners[start + 1] ?? 0,
      corners[start + 2] ?? 0,
    ] as const;
  };
  let wrongCount = 0;
  for (let index = 0; index < order.length; index += 3) {
    const [first, second, third] = [0, 1, 2].map((step) =>
      read(index + step, 0),
    ) as [Vector, Vector, Vector];
    const ahead = second.map((number, axis) => number - (first[axis] ?? 0));
    const aside = third.map((number, axis) => number - (first[axis] ?? 0));
    const [aheadX = 0, aheadY = 0, aheadZ = 0] = ahead;
    const [asideX = 0, asideY = 0, asideZ = 0] = aside;
    let towardsNormal = 0;
    for (const step of [0, 1, 2]) {
      const [normalX, normalY, normalZ] = read(index + step, 3);
      towardsNormal +=
        (aheadY * asideZ - aheadZ * asideY) * normalX +
        (aheadZ * asideX - aheadX * asideZ) * normalY +
        (aheadX * asideY - aheadY * asideX) * normalZ;
    }
    if (towardsNormal < -1e-6) wrongCount++;
  }
  expect(wrongCount).toBe(0);
});

test("a part of a machine is turned first and then moved", () => {
  const shapes = new Construction();
  shapes.arrange({ at: [10, 0, 0], heading: Math.PI / 2 }, () =>
    shapes.addBlock([0, 0, 5], [1, 1, 1], 0),
  );
  const places = readPlaces(shapes).map(({ place }) => place);
  // What was in front is on the right now.
  expect(Math.max(...places.map(([x]) => x))).toBeCloseTo(16);
  expect(Math.min(...places.map(([x]) => x))).toBeCloseTo(14);
  expect(Math.max(...places.map(([, , z]) => z))).toBeCloseTo(1);
});

test("only what the camera can see is painted", () => {
  const camera = multiply(
    createPerspective(1, 1, 0.3, 1000),
    createView([0, 0, 0], [0, 0, -10]),
  );
  const frustum = createFrustum(camera);
  const ball = { middle: [0, 0, 0] as const, radius: 1 };
  const isVisible = (x: number, z: number, size = 1) =>
    isInFrustum(frustum, createPlacement([x, 0, z], { size }), ball);
  expect(isVisible(0, -20)).toBe(true);
  expect(isVisible(0, 20)).toBe(false);
  expect(isVisible(30, -20)).toBe(false);
  // Large enough to reach into the picture
  expect(isVisible(30, -20, 25)).toBe(true);
  expect(isVisible(0, -1200)).toBe(false);
});

test("what is close is painted first, because it hides the rest", () => {
  const model = {
    corners: {},
    cornerCount: 0,
    middle: [0, 1, 0] as const,
    radius: 1,
  };
  const placeModel = (z: number) => ({
    model,
    placement: createPlacement([0, 0, z]),
  });
  const [far, near, middle] = [placeModel(-20), placeModel(-1), placeModel(-9)];
  expect(sortByDistance([far, near, middle], [0, 1, 0])).toEqual([
    near,
    middle,
    far,
  ]);
});
