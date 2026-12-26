import {
  Group,
  Mesh,
  Scene,
  SphereGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  Vector3,
  type Material,
  type Object3D,
} from "three";
import { finish } from "./material";

// Project a sphere onto a rounded shell. The analytical normals keep the
// reflections continuous where the front curves around the sides.
function createShell(power: number, segments: number) {
  const geometry = new SphereGeometry(
    1,
    segments,
    Math.round(segments * 0.625),
  );
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const point = new Vector3();
  const derivative = (coordinate: number) =>
    Math.sign(coordinate) * Math.abs(coordinate) ** (power - 1);
  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index);
    const length =
      (Math.abs(point.x) ** power +
        Math.abs(point.y) ** power +
        Math.abs(point.z) ** power) **
      (1 / power);
    position.setXYZ(
      index,
      point.x / length,
      point.y / length,
      point.z / length,
    );
    point
      .set(derivative(point.x), derivative(point.y), derivative(point.z))
      .normalize();
    normal.setXYZ(index, point.x, point.y, point.z);
  }
  return geometry;
}

export function buildScene() {
  const scene = new Scene();
  const toy = new Group();
  scene.add(toy);
  const head = new Group();
  head.position.y = 0.43;
  toy.add(head);

  const sphere = new SphereGeometry(1, 20, 12);
  const helmet = createShell(2.65, 48);
  const shell = createShell(2.65, 24);
  const cushion = createShell(3.35, 16);
  const white = finish(0xfffaff, 0.68).material;
  const trim = finish(0x8752fb, 0.8);
  const graphite = finish(0x1f1848, 0.32).material;
  const dark = finish(0x090c22, 0.28).material;
  const gold = finish(0xffac23, 0.6).material;
  const cyan = finish(0x68faff, 0.25, 0.95).material;
  const visor = finish(0x10102a, 0.34, 0, true);

  function addPart(
    parent: Object3D,
    material: Material,
    x: number,
    y: number,
    z: number,
    width: number,
    height = width,
    depth = width,
    shape = sphere,
  ) {
    const part = new Mesh(shape, material);
    part.position.set(x, y, z);
    part.scale.set(width, height, depth);
    parent.add(part);
    return part;
  }

  // Ceramic helmet with a recessed display and an inset glass rim.
  addPart(head, white, 0, 0, 0, 1.56, 1.23, 1.06, helmet);
  addPart(head, visor.material, 0, -0.045, 0.428, 1.461, 1.082, 0.79, helmet);
  addPart(head, trim.material, 0, 0.03, -0.74, 1.21, 0.915, 0.438, helmet);
  for (const offset of [-1, 0, 1]) {
    addPart(
      head,
      graphite,
      offset * 0.19,
      0,
      -1.156,
      0.042,
      0.208,
      0.037,
      cushion,
    );
  }
  const band = new CatmullRomCurve3([
    new Vector3(-1.68, 0.22, 0),
    new Vector3(-1.44, 0.975, 0),
    new Vector3(-0.69, 1.35, 0),
    new Vector3(0, 1.405, 0),
    new Vector3(0.69, 1.35, 0),
    new Vector3(1.44, 0.975, 0),
    new Vector3(1.68, 0.22, 0),
  ]);
  const headphones = new Mesh(
    new TubeGeometry(band, 36, 0.122, 10, false),
    trim.material,
  );
  head.add(headphones);

  // The neck overlaps both shells so the head can swivel independently.
  addPart(toy, graphite, 0, -0.83, 0, 0.54, 0.36, 0.48);
  addPart(toy, white, 0, -1.37, 0, 0.829, 0.704, 0.669, shell);
  addPart(toy, trim.material, 0, -1.307, -0.45, 0.717, 0.599, 0.387, shell);
  addPart(toy, graphite, 0, -1.35, 0.603, 0.351, 0.246, 0.093, shell);
  addPart(toy, cyan, 0, -1.35, 0.682, 0.166, 0.048, 0.025, cushion);
  const arms = [];
  for (const side of [-1, 1]) {
    addPart(head, graphite, side * 1.531, 0, 0, 0.236, 0.74, 0.688, shell);
    addPart(
      head,
      trim.material,
      side * 1.717,
      0.025,
      0,
      0.282,
      0.678,
      0.62,
      shell,
    );
    addPart(head, gold, side * 1.945, 0.035, 0, 0.147, 0.482, 0.455, shell);
    addPart(head, graphite, side * 2.045, 0.035, 0, 0.064, 0.276, 0.264);
    addPart(head, cyan, side * 2.099, 0.035, 0, 0.024, 0.166, 0.166);

    const arm = new Group();
    arm.position.set(side * 0.806, -1.143, 0);
    toy.add(arm);
    arms.push(arm);
    addPart(arm, graphite, side * 0.084, 0, 0, 0.206);
    addPart(
      arm,
      trim.material,
      side * 0.301,
      -0.05,
      0,
      0.206,
      0.28,
      0.266,
      shell,
    );
    addPart(arm, white, side * 0.57, -0.086, 0.026, 0.419, 0.298, 0.306, shell);
    const boot = new Group();
    boot.position.set(side * 0.45, -2.015, side * 0.278);
    boot.rotation.set(-side * 0.48, -side * 0.22, side * 0.23);
    toy.add(boot);
    addPart(boot, graphite, 0, 0.139, -0.086, 0.218, 0.268, 0.231);
    addPart(boot, trim.material, 0, -0.037, 0.053, 0.346, 0.239, 0.418, shell);
    addPart(boot, dark, 0, -0.187, 0.05, 0.297, 0.114, 0.341, shell);
    addPart(boot, cyan, 0, -0.278, 0.048, 0.176, 0.041, 0.199);
  }
  return {
    scene,
    toy,
    head,
    arms,
    face: visor.uniforms,
    accent: trim.uniforms.base.value,
  };
}
