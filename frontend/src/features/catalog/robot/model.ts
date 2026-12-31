import type { Look } from "../../../api/hub";
import { classicCostume, costumes, isRobotPicture } from "./costumes";
import { Sculpture, type Place, type RobotModel } from "./shapes";

/** Compared to the mascot, which wears nothing. */
const costumeSize = 0.92;
/** The lowest place of a robot, where it stays when it gets smaller. */
export const ground = -1.334;

/** Everything that can move on its own. */
export interface RobotParts {
  body: RobotModel;
  head: RobotModel;
  /** At the side with the smaller x, which is the right arm of the robot. */
  rightArm: RobotModel;
  leftArm: RobotModel;
  /** As its costume wants them. */
  eyes: RobotModel;
  mouth: RobotModel;
}

/** Around which place a part turns. */
export const pivots = {
  head: [0, -0.52, 0],
  rightArm: [-0.45, -0.7, 0],
  leftArm: [0.45, -0.7, 0],
  eyes: [0, 0.016, 0.8],
  mouth: [0, -0.24, 0.8],
} as const satisfies Record<string, Place>;

/** The light in the eyes, and how large the robot is compared to the mascot. */
export function describeRobot(picture: Look["picture"]): {
  light: number;
  size: number;
} {
  const costume = isRobotPicture(picture) ? costumes[picture] : classicCostume;
  return {
    light: costume.colors.light,
    size: costume === classicCostume ? 1 : costumeSize,
  };
}

/**
 * Builds a robot out of round shapes, looking towards the player.
 *
 * @param picture from the workshop, nothing for the mascot of the hub
 * @param fineness less than 1 if many robots are visible at the same time
 */
export function buildRobot(
  picture?: Look["picture"],
  fineness = 1,
): RobotModel {
  const parts = Object.values(buildRobotParts(picture, fineness));
  const { size } = describeRobot(picture);
  const vertices = parts.flatMap((part) => part.vertices);
  // Hats, horns and ears need room above the head, also while turning.
  if (size !== 1) {
    for (const vertex of vertices) {
      vertex.x *= size;
      vertex.y = ground + (vertex.y - ground) * size;
      vertex.z *= size;
    }
  }
  return { vertices, triangles: parts.flatMap(({ triangles }) => triangles) };
}

/** All of them have the size of the mascot, see `describeRobot`. */
export function buildRobotParts(
  picture?: Look["picture"],
  fineness = 1,
): RobotParts {
  const costume = isRobotPicture(picture) ? costumes[picture] : classicCostume;
  const { shell, joints, accents, light, screen } = costume.colors;
  const body = new Sculpture(fineness);
  const head = new Sculpture(fineness);
  const rightArm = new Sculpture(fineness);
  const leftArm = new Sculpture(fineness);
  const eyes = new Sculpture(fineness);
  const mouth = new Sculpture(fineness);

  // Neck, chest and belt
  body.addBody([0, -0.56, 0], [0.32, 0.24, 0.29], joints, {
    roundness: 0.6,
  });
  body.addBody([0, -0.91, 0], [0.425, 0.395, 0.36], shell, {
    roundness: 0.74,
  });
  body.addBody([0, -0.72, 0], [0.41, 0.13, 0.35], joints, {
    roundness: 0.66,
  });
  body.addRing(-0.736, 0.395, 0.339, 0.022, accents);

  // The bolt on the chest
  body.addBody([0, -0.99, 0.336], [0.16, 0.135, 0.039], accents, {
    roundness: 0.48,
  });
  const boltColor = costume.colors.bolt ?? light;
  body.addLine([0.03, -0.909], [-0.041, -0.997], 0.39, 0.018, boltColor, 0.84);
  body.addLine([-0.04, -0.997], [0.033, -0.997], 0.39, 0.017, boltColor, 0.84);
  body.addLine([0.031, -0.997], [-0.02, -1.068], 0.39, 0.018, boltColor, 0.84);

  // It floats on light.
  body.addBody([0, -1.264, 0], [0.226, 0.06, 0.215], joints, {
    roundness: 0.66,
  });
  body.addBody([0, -1.294, 0], [0.17, 0.04, 0.16], light, {
    roundness: 0.74,
    glow: 0.75,
  });

  for (const side of [-1, 1]) {
    const arm = side < 0 ? rightArm : leftArm;
    const middle = side * 0.53;
    const tilt = side * 0.39;
    arm.addBody([middle, -0.9, 0], [0.145, 0.286, 0.196], shell, {
      roundness: 0.77,
      tilt,
    });
    arm.addBody(
      [middle + side * 0.045, -0.99, 0],
      [0.14, 0.044, 0.185],
      accents,
      { roundness: 0.76, tilt },
    );
    arm.addBody(
      [middle + side * 0.097, -1.115, 0],
      [0.126, 0.118, 0.145],
      joints,
      { roundness: 0.8 },
    );
  }

  // Head, with the screen that is its face
  head.addBody([0, 0.018, -0.133], [0.908, 0.731, 0.671], accents, {
    roundness: 0.73,
    detail: 54,
  });
  head.addBody([0, 0.014, 0.006], [0.944, 0.701, 0.71], shell, {
    roundness: 0.73,
    gloss: 0.84,
    detail: 54,
  });
  head.addBody([0, -0.038, 0.278], [0.828, 0.573, 0.514], joints, {
    roundness: 0.68,
    detail: 52,
  });
  head.addBody([0, -0.039, 0.331], [0.793, 0.534, 0.514], screen, {
    roundness: 0.72,
    gloss: 0.54,
    detail: 56,
  });

  for (const side of [-1, 1]) {
    // Headphones, from the head outwards
    head.addBody([side * 0.929, -0.025, -0.03], [0.187, 0.412, 0.395], joints, {
      roundness: 0.67,
    });
    head.addBody(
      [side * 1.022, -0.022, -0.022],
      [0.156, 0.378, 0.359],
      accents,
      { roundness: 0.7 },
    );
    head.addBody([side * 1.136, -0.022, -0.022], [0.069, 0.285, 0.271], light, {
      roundness: 0.87,
      glow: 0.25,
    });
    head.addBody([side * 1.172, -0.022, -0.022], [0.055, 0.23, 0.218], joints, {
      roundness: 0.86,
    });
    head.addBody([side * 1.217, -0.022, -0.022], [0.03, 0.146, 0.14], accents, {
      roundness: 0.95,
    });
    for (const position of [-1, 0, 1]) {
      head.addBody(
        [side * 1.247, -0.015, position * 0.06],
        [0.011, 0.073 - Math.abs(position) * 0.026, 0.012],
        light,
        { roundness: 0.72, glow: 0.8, detail: 10 },
      );
    }
  }

  costume.addParts({ head, eyes, mouth }, costume.colors);
  return { body, head, rightArm, leftArm, eyes, mouth };
}
