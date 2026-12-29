import { expect, test } from "vitest";

import { costumes } from "./costumes";
import { buildRobot } from "./model";
import { paintRobot, type Pose } from "./paintRobot";

const size = 60;
const robot = buildRobot();
const paint = (pose: Pose, model = robot) => paintRobot(model, size, pose);
const pictures = Object.keys(costumes) as (keyof typeof costumes)[];

/** The brightness of a pixel, or undefined where there is no robot. */
function getBrightness(
  pixels: Uint8ClampedArray,
  x: number,
  y: number,
): number | undefined {
  const pixel = (y * size + x) * 4;
  const [red = 0, green = 0, blue = 0, opacity] = pixels.subarray(
    pixel,
    pixel + 4,
  );
  return opacity ? red + green + blue : undefined;
}

test.each([undefined, ...pictures])("%s fits into the picture", (picture) => {
  const pixels = paint({ yaw: -0.4, pitch: 0.08 }, buildRobot(picture));
  expect(getBrightness(pixels, size / 2, size / 2)).toBeDefined();
  for (let place = 0; place < size; place++) {
    for (const [x, y] of [
      [place, 0],
      [place, size - 1],
      [0, place],
      [size - 1, place],
    ] as const) {
      expect(getBrightness(pixels, x, y)).toBeUndefined();
    }
  }
});

test("the dark screen faces the player, and the bright shell is behind", () => {
  const faceHeight = Math.round(size * 0.46);
  const front = getBrightness(paint({ yaw: 0, pitch: 0 }), 30, faceHeight);
  const back = getBrightness(paint({ yaw: Math.PI, pitch: 0 }), 30, faceHeight);
  expect(front).toBeLessThan(180);
  expect(back).toBeGreaterThan(250);
});

test("a whole turn ends where it began", () => {
  const start = paint({ yaw: 0, pitch: 0.1 });
  const end = paint({ yaw: 2 * Math.PI, pitch: 0.1 });
  const differentCount = start.filter(
    (channel, index) => Math.abs(channel - (end[index] ?? 0)) > 2,
  ).length;
  expect(differentCount).toBe(0);
});

test("every robot of the workshop looks different", () => {
  const images = [undefined, ...pictures].map((picture) =>
    paint({ yaw: 0, pitch: 0 }, buildRobot(picture)).join(),
  );
  expect(new Set(images).size).toBe(pictures.length + 1);
});

test("all surfaces have a direction, so that light can fall on them", () => {
  for (const picture of pictures) {
    const lengths = buildRobot(picture).vertices.map(
      ({ normalX, normalY, normalZ }) => Math.hypot(normalX, normalY, normalZ),
    );
    expect(lengths.every((length) => Math.abs(length - 1) < 0.001)).toBe(true);
  }
});
