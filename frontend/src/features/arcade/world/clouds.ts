import { createRandom } from "./Construction";
import { floor } from "./hall";
import type { Vector } from "./matrix";
import { sea } from "./surroundings";

/** A picture of a cloud somewhere in the sky. */
interface Cloud {
  x: number;
  y: number;
  z: number;
  size: number;
  /** Which of the eight pictures: 0 to 2 are towers, 6 and 7 only mist. */
  picture: number;
  isMirrored: boolean;
  opacity: number;
  /** How far the wind moves it, in meters */
  drift: number;
}

/** Place, size, picture, side and opacity */
export const numbersPerCloud = 7;

const goldenAngle = 2.4;
/** What rises from the lowest clouds starts within them. */
const footHeight = sea.bottom + sea.height * 0.35;

/** @param feet where something stands in the clouds, which gets some mist */
export function placeClouds(feet: readonly Vector[]): Cloud[] {
  const random = createRandom(17 * 7919);
  const clouds: Cloud[] = [];
  const add = (
    angle: number,
    distance: number,
    cloud: Pick<Cloud, "y" | "size" | "picture"> & Partial<Cloud>,
  ) =>
    clouds.push({
      x: floor.x + Math.sin(angle) * distance,
      z: floor.z + Math.cos(angle) * distance,
      isMirrored: random() < 0.5,
      opacity: 1,
      drift: 2 + random() * 4,
      ...cloud,
    });
  // Mountains on the horizon
  for (let index = 0; index < 26; index++) {
    add((index / 26) * 2 * Math.PI + random() * 0.18, 250 + random() * 190, {
      y: footHeight,
      size: 74 + random() * 58,
      picture: Math.floor(random() * 3),
    });
  }
  // Closer mountains, between the platform and the towers
  for (let index = 0; index < 17; index++) {
    add((index / 17) * 2 * Math.PI + random() * 0.2, 78 + random() * 62, {
      y: footHeight + 3 + random() * 5,
      size: 52 + random() * 36,
      picture: index % 3,
    });
  }
  // Smaller ones that rise all around
  for (let index = 0; index < 54; index++) {
    const share = random();
    add(index * goldenAngle, 46 + share * 130, {
      y: footHeight + random() * 4,
      size: 18 + share * 22 + random() * 12,
      picture: Math.floor(random() * 6),
    });
  }
  // Some that float freely
  for (let index = 0; index < 18; index++) {
    add(index * goldenAngle + 1, 62 + random() * 95, {
      y: 4 + random() * 34,
      size: 9 + random() * 15,
      picture: 3 + Math.floor(random() * 4),
      drift: 5 + random() * 7,
    });
  }
  // Around the edge of the platform, so that it lies in the clouds
  for (let index = 0; index < 18; index++) {
    add((index / 18) * 2 * Math.PI + random() * 0.2, 33 + random() * 7, {
      y: -13 - random() * 3,
      size: 13 + random() * 7,
      picture: 3 + Math.floor(random() * 3),
      drift: 1,
    });
  }
  for (const [x, , z] of feet) {
    for (const side of [-1, 1]) {
      add(0, 0, {
        x: x + side * (3 + random() * 5),
        y: -17 - random() * 3,
        z: z + 6 + random() * 4,
        size: 20 + random() * 10,
        picture: side > 0 ? 3 : 5,
        opacity: 0.95,
        drift: 1.5,
      });
    }
  }
  return clouds;
}

/** From the back to the front, because they are transparent. */
export function describeClouds(
  clouds: readonly Cloud[],
  seconds: number,
  [eyeX, eyeY, eyeZ]: Vector,
): Float32Array<ArrayBuffer> {
  const numbers = new Float32Array(clouds.length * numbersPerCloud);
  clouds
    .map((cloud, index) => {
      const x = cloud.x + Math.sin(seconds * 0.035 + index * 1.7) * cloud.drift;
      const distance = Math.hypot(x - eyeX, cloud.y - eyeY, cloud.z - eyeZ);
      return { cloud, x, distance };
    })
    .sort((first, second) => second.distance - first.distance)
    .forEach(({ cloud, x }, index) => {
      const { y, z, size, picture, isMirrored, opacity } = cloud;
      numbers.set(
        [x, y, z, size, picture, isMirrored ? -1 : 1, opacity],
        index * numbersPerCloud,
      );
    });
  return numbers;
}

/** The corners of the lowest clouds, closer together in the middle. */
export function createSeaGrid(): {
  corners: Float32Array<ArrayBuffer>;
  order: Uint32Array<ArrayBuffer>;
} {
  const reach = 640;
  const lineCount = 170;
  const lines = Array.from({ length: lineCount + 1 }, (_, index) => {
    const share = (index / lineCount) * 2 - 1;
    const size = Math.abs(share);
    return Math.sign(share) * reach * (0.32 * size + 0.68 * size ** 2.6);
  });
  const order: number[] = [];
  const corners = lines.flatMap((z, row) =>
    lines.flatMap((x, column) => {
      const corner = row * lines.length + column;
      if (row > 0 && column > 0) {
        const above = corner - lines.length;
        order.push(above - 1, corner - 1, corner, above - 1, corner, above);
      }
      return [floor.x + x, floor.z + z];
    }),
  );
  return {
    corners: new Float32Array(corners),
    order: Uint32Array.from(order),
  };
}
