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

/** Like everything looks in a mirror on the floor. */
export function mirror(camera: Matrix): Matrix {
  const mirrored = new Float32Array(camera);
  for (let row = 4; row < 8; row++) mirrored[row] = -(camera[row] ?? 0);
  return mirrored;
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
