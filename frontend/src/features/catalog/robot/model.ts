import type { Look } from "../../../api/hub";
import { classicCostume, costumes, isRobotPicture } from "./costumes";
import { Sculpture, type RobotModel } from "./shapes";

/** Compared to the mascot, which wears nothing. */
const costumeSize = 0.92;
/** The lowest place of a robot, where it stays when it gets smaller. */
export const ground = -1.334;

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
  const costume = isRobotPicture(picture) ? costumes[picture] : classicCostume;
  const { shell, joints, accents, light, screen } = costume.colors;
  const sculpture = new Sculpture(fineness);

  // Neck, chest and belt
  sculpture.addBody([0, -0.56, 0], [0.32, 0.24, 0.29], joints, {
    roundness: 0.6,
  });
  sculpture.addBody([0, -0.91, 0], [0.425, 0.395, 0.36], shell, {
    roundness: 0.74,
  });
  sculpture.addBody([0, -0.72, 0], [0.41, 0.13, 0.35], joints, {
    roundness: 0.66,
  });
  sculpture.addRing(-0.736, 0.395, 0.339, 0.022, accents);

  // The bolt on the chest
  sculpture.addBody([0, -0.99, 0.336], [0.16, 0.135, 0.039], accents, {
    roundness: 0.48,
  });
  const boltColor = costume.colors.bolt ?? light;
  sculpture.addLine(
    [0.03, -0.909],
    [-0.041, -0.997],
    0.39,
    0.018,
    boltColor,
    0.84,
  );
  sculpture.addLine(
    [-0.04, -0.997],
    [0.033, -0.997],
    0.39,
    0.017,
    boltColor,
    0.84,
  );
  sculpture.addLine(
    [0.031, -0.997],
    [-0.02, -1.068],
    0.39,
    0.018,
    boltColor,
    0.84,
  );

  // It floats on light.
  sculpture.addBody([0, -1.264, 0], [0.226, 0.06, 0.215], joints, {
    roundness: 0.66,
  });
  sculpture.addBody([0, -1.294, 0], [0.17, 0.04, 0.16], light, {
    roundness: 0.74,
    glow: 0.75,
  });

  for (const side of [-1, 1]) {
    const arm = side * 0.53;
    const tilt = side * 0.39;
    sculpture.addBody([arm, -0.9, 0], [0.145, 0.286, 0.196], shell, {
      roundness: 0.77,
      tilt,
    });
    sculpture.addBody(
      [arm + side * 0.045, -0.99, 0],
      [0.14, 0.044, 0.185],
      accents,
      { roundness: 0.76, tilt },
    );
    sculpture.addBody(
      [arm + side * 0.097, -1.115, 0],
      [0.126, 0.118, 0.145],
      joints,
      { roundness: 0.8 },
    );
  }

  // Head, with the screen that is its face
  sculpture.addBody([0, 0.018, -0.133], [0.908, 0.731, 0.671], accents, {
    roundness: 0.73,
    detail: 54,
  });
  sculpture.addBody([0, 0.014, 0.006], [0.944, 0.701, 0.71], shell, {
    roundness: 0.73,
    gloss: 0.84,
    detail: 54,
  });
  sculpture.addBody([0, -0.038, 0.278], [0.828, 0.573, 0.514], joints, {
    roundness: 0.68,
    detail: 52,
  });
  sculpture.addBody([0, -0.039, 0.331], [0.793, 0.534, 0.514], screen, {
    roundness: 0.72,
    gloss: 0.54,
    detail: 56,
  });

  for (const side of [-1, 1]) {
    // Headphones, from the head outwards
    sculpture.addBody(
      [side * 0.929, -0.025, -0.03],
      [0.187, 0.412, 0.395],
      joints,
      { roundness: 0.67 },
    );
    sculpture.addBody(
      [side * 1.022, -0.022, -0.022],
      [0.156, 0.378, 0.359],
      accents,
      { roundness: 0.7 },
    );
    sculpture.addBody(
      [side * 1.136, -0.022, -0.022],
      [0.069, 0.285, 0.271],
      light,
      { roundness: 0.87, glow: 0.25 },
    );
    sculpture.addBody(
      [side * 1.172, -0.022, -0.022],
      [0.055, 0.23, 0.218],
      joints,
      { roundness: 0.86 },
    );
    sculpture.addBody(
      [side * 1.217, -0.022, -0.022],
      [0.03, 0.146, 0.14],
      accents,
      { roundness: 0.95 },
    );
    for (const position of [-1, 0, 1]) {
      sculpture.addBody(
        [side * 1.247, -0.015, position * 0.06],
        [0.011, 0.073 - Math.abs(position) * 0.026, 0.012],
        light,
        { roundness: 0.72, glow: 0.8, detail: 10 },
      );
    }
  }

  costume.addParts(sculpture, costume.colors);
  // Hats, horns and ears need room above the head, also while turning.
  if (costume !== classicCostume) {
    for (const vertex of sculpture.vertices) {
      vertex.x *= costumeSize;
      vertex.y = ground + (vertex.y - ground) * costumeSize;
      vertex.z *= costumeSize;
    }
  }
  return sculpture;
}
