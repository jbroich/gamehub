import type { Look } from "../../../api/hub";
import {
  buildRobotParts,
  describeRobot,
  ground,
  pivots,
} from "../../catalog/robot/model";
import {
  Sculpture,
  type Finish,
  type RobotModel,
} from "../../catalog/robot/shapes";
import type {
  ArcadeRenderer,
  PlacedModel,
  StoredModel,
} from "./ArcadeRenderer";
import type { FloorPlace } from "./hall";
import { createTurn, multiply } from "./matrix";
import type { Eyes, Mouth, RobotPose } from "./RobotMotion";

/** Robots float, so there is a little space below them. */
const hoveringHeight = 0.2;
/** Longer than on the still pictures, or nobody would see what they do. */
const armScale = [1.2, 1.38, 1.2] as const;
const eyeDistance = 0.316;
const tongue = 0xff5d7e;

export interface AnimatedRobot {
  size: number;
  body: StoredModel;
  head: StoredModel;
  rightArm: StoredModel;
  leftArm: StoredModel;
  eyes: Record<Eyes, StoredModel>;
  mouth: Record<Mouth, StoredModel>;
  jet: StoredModel;
}

/** @param fineness see `buildRobotParts` */
export function storeRobot(
  renderer: ArcadeRenderer,
  picture: Look["picture"],
  fineness: number,
): AnimatedRobot {
  const parts = buildRobotParts(picture, fineness);
  const { light, size } = describeRobot(picture);
  const store = (model: RobotModel) => renderer.storeModel(model);
  return {
    size,
    body: store(parts.body),
    head: store(parts.head),
    rightArm: store(parts.rightArm),
    leftArm: store(parts.leftArm),
    eyes: {
      OWN: store(parts.eyes),
      HAPPY: store(buildEyes("HAPPY", light)),
      WIDE: store(buildEyes("WIDE", light)),
      CLOSED: store(buildEyes("CLOSED", light)),
      SQUINTING: store(buildEyes("SQUINTING", light)),
    },
    mouth: {
      OWN: store(parts.mouth),
      GRINNING: store(buildMouth("GRINNING", light)),
      OPEN: store(buildMouth("OPEN", light)),
      SMALL: store(buildMouth("SMALL", light)),
    },
    jet: store(buildJet(light)),
  };
}

/** Where every part of a robot is in one moment. */
export function placeRobot(
  robot: AnimatedRobot,
  { x, z }: FloorPlace,
  heading: number,
  standingHeight: number,
  scale: number,
  pose: RobotPose,
): PlacedModel[] {
  const size = robot.size * scale;
  const width = size * (1 - pose.stretch * 0.5);
  const root = createTurn(
    [0, ground, 0],
    [pose.lean, heading + pose.spin, pose.roll],
    [width, size * (1 + pose.stretch), width],
    [x, standingHeight + hoveringHeight * scale + pose.height - ground, z],
  );
  const { head } = pose;
  const headPlacement = multiply(
    root,
    createTurn(pivots.head, [head.turnX, head.turnY, head.turnZ]),
  );
  const placeArm = (side: -1 | 1, { lift, swing }: RobotPose["rightArm"]) => {
    // The head is so wide that short arms would disappear behind it.
    const raised = Math.max(0, Math.min(1, lift / 1.6));
    return multiply(
      root,
      createTurn(
        side < 0 ? pivots.rightArm : pivots.leftArm,
        [-swing - raised * 0.35, 0, side * lift],
        [armScale[0], armScale[1] + raised * 0.75, armScale[2]],
        [side * raised * 0.26, 0, raised * 0.22],
      ),
    );
  };
  const gaze = [pose.gaze.x, pose.gaze.y, 0] as const;
  return [
    { model: robot.body, placement: root },
    { model: robot.head, placement: headPlacement },
    {
      model: robot.rightArm,
      placement: placeArm(-1, pose.rightArm),
    },
    { model: robot.leftArm, placement: placeArm(1, pose.leftArm) },
    {
      model: robot.eyes[pose.eyes],
      placement: multiply(
        headPlacement,
        createTurn(pivots.eyes, [0, 0, 0], [1, pose.eyeOpening, 1], gaze),
      ),
    },
    {
      model: robot.mouth[pose.mouth],
      placement: multiply(
        headPlacement,
        createTurn(pivots.mouth, [0, 0, 0], [1, 1, 1], gaze),
      ),
    },
    {
      model: robot.jet,
      placement: multiply(
        root,
        createTurn(
          [0, ground + 0.02, 0],
          [0, 0, 0],
          [
            0.8 + pose.jet * 0.2,
            Math.max(0.05, pose.jet),
            0.8 + pose.jet * 0.2,
          ],
        ),
      ),
    },
  ];
}

/** Below the robot, 1 unit is a little more than the space to the floor. */
function buildJet(light: number): Sculpture {
  const jet = new Sculpture(0.6);
  const addFlame = (width: number, length: number, color: number) =>
    jet.addTurned(
      [
        [0, ground - length],
        [width * 0.45, ground - length * 0.6],
        [width, ground - length * 0.15],
        [width * 0.8, ground + 0.03],
        [0, ground + 0.04],
      ],
      color,
      { depth: 1, glow: 1.5, gloss: 0, detail: 20 },
    );
  addFlame(0.17, 0.42, light);
  addFlame(0.1, 0.5, 0xffffff);
  return jet;
}

export function buildEyes(
  eyes: Exclude<Eyes, "OWN">,
  light: number,
): Sculpture {
  const sculpture = new Sculpture(0.6);
  for (const side of [-1, 1]) {
    const middle = side * eyeDistance;
    const addStroke = (points: readonly (readonly [number, number])[]) =>
      addFaceLine(
        sculpture,
        points.map(([x, y]) => [middle + side * x, y] as const),
        0.036,
        light,
      );
    switch (eyes) {
      case "HAPPY":
        addStroke([
          [-0.13, -0.05],
          [-0.08, 0.06],
          [0, 0.1],
          [0.08, 0.06],
          [0.13, -0.05],
        ]);
        break;
      case "CLOSED":
        addStroke([
          [-0.13, 0.02],
          [-0.06, -0.03],
          [0.06, -0.03],
          [0.13, 0.02],
        ]);
        break;
      case "SQUINTING":
        // Towards the nose, like > <
        addStroke([
          [0.12, 0.11],
          [0, 0.055],
          [-0.11, 0.01],
        ]);
        addStroke([
          [0.12, -0.09],
          [0, -0.035],
          [-0.11, 0.01],
        ]);
        break;
      case "WIDE":
        sculpture.addBody([middle, 0.03, 0.831], [0.13, 0.19, 0.036], light, {
          glow: 0.88,
        });
        sculpture.addBody([middle, 0.03, 0.852], [0.062, 0.1, 0.026], 0x17122e);
        sculpture.addBody(
          [middle + 0.03, 0.09, 0.874],
          [0.03, 0.036, 0.012],
          0xffffff,
          { glow: 0.8, detail: 14 },
        );
    }
  }
  return sculpture;
}

export function buildMouth(
  mouth: Exclude<Mouth, "OWN">,
  light: number,
): Sculpture {
  const sculpture = new Sculpture(0.6);
  if (mouth === "SMALL") {
    addFaceLine(
      sculpture,
      [
        [-0.06, -0.25],
        [0, -0.235],
        [0.06, -0.25],
      ],
      0.018,
      light,
    );
  } else if (mouth === "OPEN") {
    const finish: Finish = { glow: 0.88 };
    sculpture.addBody([0, -0.265, 0.825], [0.12, 0.14, 0.04], light, finish);
    sculpture.addBody([0, -0.265, 0.85], [0.082, 0.1, 0.026], 0x2a0f2c);
  } else {
    // Straight at the top, round at the bottom, with a tongue
    const outline = (size: number) => [
      ...Array.from({ length: 13 }, (_, index) => {
        const angle = Math.PI + (index / 12) * Math.PI;
        return [
          Math.cos(angle) * 0.2 * size,
          Math.sin(angle) * 0.17 * size,
        ] as const;
      }),
    ];
    sculpture.addPlate([0, -0.185, 0.822], outline(1), 0.03, light, {
      glow: 0.88,
    });
    sculpture.addPlate([0, -0.2, 0.84], outline(0.78), 0.024, 0x2a0f2c);
    sculpture.addBody([0, -0.295, 0.855], [0.075, 0.035, 0.018], tongue, {
      glow: 0.3,
      detail: 16,
    });
  }
  return sculpture;
}

/** A line on the face with round ends. */
function addFaceLine(
  sculpture: Sculpture,
  points: readonly (readonly [number, number])[],
  thickness: number,
  light: number,
) {
  sculpture.addTube(
    points.map(([x, y]) => [x, y, 0.838]),
    points.map(() => thickness),
    light,
    { glow: 0.88, detail: 12 },
  );
  for (const point of [points[0], points[points.length - 1]]) {
    if (!point) continue;
    sculpture.addBody(
      [point[0], point[1], 0.838],
      [thickness, thickness, thickness],
      light,
      { glow: 0.88, detail: 12 },
    );
  }
}
