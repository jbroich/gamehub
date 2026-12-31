/** 4 by 4, column after column, like WebGL expects it. */
export type Matrix = Float32Array;

export type Vector = readonly [x: number, y: number, z: number];

export function multiply(first: Matrix, second: Matrix): Matrix {
  const product = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let index = 0; index < 4; index++) {
        sum +=
          (first[index * 4 + row] ?? 0) * (second[column * 4 + index] ?? 0);
      }
      product[column * 4 + row] = sum;
    }
  }
  return product;
}

/**
 * @param fieldOfView from the lower to the upper edge, in radians
 * @param shift how far everything moves to the right and up, 1 is half of the screen
 */
export function createPerspective(
  fieldOfView: number,
  aspectRatio: number,
  near: number,
  far: number,
  [shiftRight, shiftUp]: readonly [number, number] = [0, 0],
): Matrix {
  const scale = 1 / Math.tan(fieldOfView / 2);
  // prettier-ignore
  return new Float32Array([
    scale / aspectRatio, 0, 0, 0,
    0, scale, 0, 0,
    -shiftRight, -shiftUp, (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0,
  ]);
}

/** Between two places. */
export const mix = (from: Vector, to: Vector, share: number): Vector => [
  from[0] + (to[0] - from[0]) * share,
  from[1] + (to[1] - from[1]) * share,
  from[2] + (to[2] - from[2]) * share,
];

/** Moves everything so that the camera is in the middle and looks at the target. */
export function createView([eyeX, eyeY, eyeZ]: Vector, target: Vector): Matrix {
  const [backX, backY, backZ] = shorten([
    eyeX - target[0],
    eyeY - target[1],
    eyeZ - target[2],
  ]);
  const [rightX, , rightZ] = shorten([backZ, 0, -backX]);
  const upX = backY * rightZ;
  const upY = backZ * rightX - backX * rightZ;
  const upZ = -backY * rightX;
  // prettier-ignore
  return new Float32Array([
    rightX, upX, backX, 0,
    0, upY, backY, 0,
    rightZ, upZ, backZ, 0,
    -(rightX * eyeX + rightZ * eyeZ),
    -(upX * eyeX + upY * eyeY + upZ * eyeZ),
    -(backX * eyeX + backY * eyeY + backZ * eyeZ),
    1,
  ]);
}

/**
 * Puts something into the world.
 *
 * @param heading to which side it looks: 0 is towards the entrance
 * @param lean how far it leans forward
 */
export function createPlacement(
  [x, y, z]: Vector,
  { heading = 0, lean = 0, size = 1 } = {},
): Matrix {
  const cosineHeading = Math.cos(heading) * size;
  const sineHeading = Math.sin(heading) * size;
  const cosineLean = Math.cos(lean);
  const sineLean = Math.sin(lean);
  // prettier-ignore
  return new Float32Array([
    cosineHeading, 0, -sineHeading, 0,
    sineHeading * sineLean, cosineLean * size, cosineHeading * sineLean, 0,
    sineHeading * cosineLean, -sineLean * size, cosineHeading * cosineLean, 0,
    x, y, z, 1,
  ]);
}

/**
 * Moves something that is already in place, around a point of its own.
 *
 * @param turn around the axes to the right, up and to the front, in this order
 */
export function createTurn(
  [pivotX, pivotY, pivotZ]: Vector,
  [turnX, turnY, turnZ]: Vector,
  [scaleX, scaleY, scaleZ]: Vector = [1, 1, 1],
  [moveX, moveY, moveZ]: Vector = [0, 0, 0],
): Matrix {
  const [cosineX, sineX] = [Math.cos(turnX), Math.sin(turnX)];
  const [cosineY, sineY] = [Math.cos(turnY), Math.sin(turnY)];
  const [cosineZ, sineZ] = [Math.cos(turnZ), Math.sin(turnZ)];
  // First around the front, then to the right, then up
  const right: Vector = [
    cosineY * cosineZ + sineY * sineX * sineZ,
    cosineX * sineZ,
    -sineY * cosineZ + cosineY * sineX * sineZ,
  ];
  const up: Vector = [
    -cosineY * sineZ + sineY * sineX * cosineZ,
    cosineX * cosineZ,
    sineY * sineZ + cosineY * sineX * cosineZ,
  ];
  const front: Vector = [sineY * cosineX, -sineX, cosineY * cosineX];
  const place = (axis: 0 | 1 | 2, pivot: number, move: number) =>
    pivot +
    move -
    (right[axis] * scaleX * pivotX +
      up[axis] * scaleY * pivotY +
      front[axis] * scaleZ * pivotZ);
  // prettier-ignore
  return new Float32Array([
    right[0] * scaleX, right[1] * scaleX, right[2] * scaleX, 0,
    up[0] * scaleY, up[1] * scaleY, up[2] * scaleY, 0,
    front[0] * scaleZ, front[1] * scaleZ, front[2] * scaleZ, 0,
    place(0, pivotX, moveX), place(1, pivotY, moveY), place(2, pivotZ, moveZ), 1,
  ]);
}

/** Without perspective, like the sun sees everything. */
export function createParallelView(
  middle: Vector,
  towardsLight: Vector,
  radius: number,
): Matrix {
  const distance = radius * 1.5;
  const [x, y, z] = shorten(towardsLight);
  const view = createView(
    [
      middle[0] + x * distance,
      middle[1] + y * distance,
      middle[2] + z * distance,
    ],
    middle,
  );
  // prettier-ignore
  const flat = new Float32Array([
    1 / radius, 0, 0, 0,
    0, 1 / radius, 0, 0,
    0, 0, -1 / distance, 0,
    0, 0, -1, 1,
  ]);
  return multiply(flat, view);
}

/**
 * Where a point of the world is on the screen, from -1 to 1 in both directions.
 * Nothing if it is behind the camera.
 */
export function project(
  camera: Matrix,
  [x, y, z]: Vector,
): { x: number; y: number; distance: number } | undefined {
  const read = (row: number) =>
    (camera[row] ?? 0) * x +
    (camera[4 + row] ?? 0) * y +
    (camera[8 + row] ?? 0) * z +
    (camera[12 + row] ?? 0);
  const distance = read(3);
  if (distance < 0.1) return undefined;
  return { x: read(0) / distance, y: read(1) / distance, distance };
}

export function shorten([x, y, z]: Vector): Vector {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

/** The six sides of what a camera sees, with four numbers each. */
export function createFrustum(camera: Matrix): Float32Array {
  const sides = new Float32Array(24);
  const read = (row: number, column: number) => camera[column * 4 + row] ?? 0;
  for (let side = 0; side < 6; side++) {
    const row = side >> 1;
    const sign = side % 2 === 0 ? 1 : -1;
    const numbers = [0, 1, 2, 3].map(
      (column) => read(3, column) + sign * read(row, column),
    );
    const length = Math.hypot(...numbers.slice(0, 3)) || 1;
    sides.set(
      numbers.map((number) => number / length),
      side * 4,
    );
  }
  return sides;
}

/** Where a point of a model is in the arcade */
export function findPlace(placement: Matrix, [x, y, z]: Vector): Vector {
  const read = (index: number) => placement[index] ?? 0;
  const placeAlong = (row: number) =>
    read(row) * x + read(4 + row) * y + read(8 + row) * z + read(12 + row);
  return [placeAlong(0), placeAlong(1), placeAlong(2)];
}

/** Whether a ball around something can be seen at all. */
export function isInFrustum(
  frustum: Float32Array,
  placement: Matrix,
  { middle, radius }: { middle: Vector; radius: number },
): boolean {
  const read = (index: number) => placement[index] ?? 0;
  const place = findPlace(placement, middle);
  const size = Math.max(
    Math.hypot(read(0), read(1), read(2)),
    Math.hypot(read(4), read(5), read(6)),
    Math.hypot(read(8), read(9), read(10)),
  );
  for (let side = 0; side < 6; side++) {
    const distance =
      (frustum[side * 4] ?? 0) * place[0] +
      (frustum[side * 4 + 1] ?? 0) * place[1] +
      (frustum[side * 4 + 2] ?? 0) * place[2] +
      (frustum[side * 4 + 3] ?? 0);
    if (distance < -radius * size) return false;
  }
  return true;
}
