import type { Matrix } from "./matrix";
import { createMesh, numbersPerCorner, screenArea, type Mesh } from "./meshes";
import {
  floorProgram,
  glowProgram,
  screenProgram,
  solidProgram,
} from "./shaders";
import { stage, wallDistance, type FloorPlace } from "./hall";
import type { RobotModel } from "../../catalog/robot/shapes";

/** A model that is stored on the graphics card. */
export interface StoredModel {
  corners: WebGLVertexArrayObject;
  cornerCount: number;
}

interface Program {
  program: WebGLProgram;
  find: (name: string) => WebGLUniformLocation | null;
}

export interface Glow {
  place: FloorPlace;
  height?: number;
  size: number;
  color: readonly [red: number, green: number, blue: number, opacity: number];
}

const screenImageWidth = 512;
const screenImageHeight = 320;

/** Nothing if the browser has no WebGL, or is not allowed to use it. */
export function createRenderer(
  canvas: HTMLCanvasElement,
): ArcadeRenderer | undefined {
  const context = canvas.getContext("webgl2", { antialias: true });
  if (!context) return undefined;
  try {
    return new ArcadeRenderer(context);
  } catch (error) {
    console.error(error);
    return undefined;
  }
}

/**
 * Paints the arcade with WebGL, because `paintRobot` is only fast enough for a
 * single robot. Without a library, see docs/adr/039.
 */
export class ArcadeRenderer {
  private readonly solid: Program;
  private readonly floor: Program;
  private readonly glow: Program;
  private readonly screen: Program;
  /** A square from 0 to 1, which every program moves to its place. */
  private readonly square: WebGLVertexArrayObject;

  constructor(private readonly context: WebGL2RenderingContext) {
    this.solid = this.createProgram(solidProgram);
    this.floor = this.createProgram(floorProgram);
    this.glow = this.createProgram(glowProgram);
    this.screen = this.createProgram(screenProgram);
    this.square = this.createSquare();
  }

  private createProgram(source: { vertex: string; fragment: string }): Program {
    const { context } = this;
    const program = context.createProgram();
    for (const [type, code] of [
      [context.VERTEX_SHADER, source.vertex],
      [context.FRAGMENT_SHADER, source.fragment],
    ] as const) {
      const shader = context.createShader(type);
      if (!shader) throw new Error("The graphics card is not available");
      context.shaderSource(shader, code);
      context.compileShader(shader);
      context.attachShader(program, shader);
      if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) {
        throw new Error(context.getShaderInfoLog(shader) ?? "Invalid shader");
      }
    }
    context.linkProgram(program);
    if (!context.getProgramParameter(program, context.LINK_STATUS)) {
      throw new Error(context.getProgramInfoLog(program) ?? "Invalid program");
    }
    const locations = new Map<string, WebGLUniformLocation | null>();
    return {
      program,
      find(name) {
        if (!locations.has(name)) {
          locations.set(name, context.getUniformLocation(program, name));
        }
        return locations.get(name) ?? null;
      },
    };
  }

  private createSquare(): WebGLVertexArrayObject {
    const { context } = this;
    const square = context.createVertexArray();
    context.bindVertexArray(square);
    context.bindBuffer(context.ARRAY_BUFFER, context.createBuffer());
    context.bufferData(
      context.ARRAY_BUFFER,
      new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
      context.STATIC_DRAW,
    );
    context.enableVertexAttribArray(0);
    context.vertexAttribPointer(0, 2, context.FLOAT, false, 0, 0);
    return square;
  }

  storeModel(model: RobotModel): StoredModel {
    const { context } = this;
    const { corners: numbers, order }: Mesh = createMesh(model);
    const corners = context.createVertexArray();
    context.bindVertexArray(corners);
    context.bindBuffer(context.ARRAY_BUFFER, context.createBuffer());
    context.bufferData(context.ARRAY_BUFFER, numbers, context.STATIC_DRAW);
    context.bindBuffer(context.ELEMENT_ARRAY_BUFFER, context.createBuffer());
    context.bufferData(
      context.ELEMENT_ARRAY_BUFFER,
      order,
      context.STATIC_DRAW,
    );
    // Position, normal, color, then gloss and glow
    for (const [location, size, offset] of [
      [0, 3, 0],
      [1, 3, 3],
      [2, 3, 6],
      [3, 2, 9],
    ] as const) {
      context.enableVertexAttribArray(location);
      context.vertexAttribPointer(
        location,
        size,
        context.FLOAT,
        false,
        numbersPerCorner * 4,
        offset * 4,
      );
    }
    context.bindVertexArray(null);
    return { corners, cornerCount: order.length };
  }

  /** @param drawImage gets an area to fill */
  storeImage(
    drawImage: (
      context: CanvasRenderingContext2D,
      width: number,
      height: number,
    ) => void,
  ): WebGLTexture {
    const { context } = this;
    const canvas = document.createElement("canvas");
    canvas.width = screenImageWidth;
    canvas.height = screenImageHeight;
    const canvasContext = canvas.getContext("2d");
    if (canvasContext) {
      drawImage(canvasContext, screenImageWidth, screenImageHeight);
    }
    const texture = context.createTexture();
    context.bindTexture(context.TEXTURE_2D, texture);
    context.texImage2D(
      context.TEXTURE_2D,
      0,
      context.RGBA,
      context.RGBA,
      context.UNSIGNED_BYTE,
      canvas,
    );
    context.generateMipmap(context.TEXTURE_2D);
    context.texParameteri(
      context.TEXTURE_2D,
      context.TEXTURE_MIN_FILTER,
      context.LINEAR_MIPMAP_LINEAR,
    );
    return texture;
  }

  removeImage(texture: WebGLTexture) {
    this.context.deleteTexture(texture);
  }

  /** Has to be called before everything else of a picture. */
  startPicture(camera: Matrix, cameraYaw: number, seconds: number) {
    const { context } = this;
    context.viewport(0, 0, context.canvas.width, context.canvas.height);
    context.clearColor(0.075, 0.03, 0.165, 1);
    context.clear(context.COLOR_BUFFER_BIT | context.DEPTH_BUFFER_BIT);
    context.enable(context.DEPTH_TEST);
    context.blendFunc(context.SRC_ALPHA, context.ONE_MINUS_SRC_ALPHA);
    for (const { program, find } of [
      this.solid,
      this.floor,
      this.glow,
      this.screen,
    ]) {
      context.useProgram(program);
      context.uniformMatrix4fv(find("camera"), false, camera);
      context.uniform1f(find("cameraYaw"), cameraYaw);
      context.uniform1f(find("time"), seconds);
    }
  }

  /** @param marker where the player walks to, if they do */
  paintFloor(hallLength: number, marker?: FloorPlace) {
    const { context, floor } = this;
    context.useProgram(floor.program);
    context.uniform4f(
      floor.find("area"),
      -wallDistance,
      -hallLength,
      wallDistance,
      12,
    );
    context.uniform3f(floor.find("stage"), stage.x, stage.z, stage.radius);
    context.uniform3f(
      floor.find("marker"),
      marker?.x ?? 0,
      marker?.z ?? 0,
      marker ? 1 : 0,
    );
    context.bindVertexArray(this.square);
    context.drawArrays(context.TRIANGLE_STRIP, 0, 4);
  }

  /** @param isOneSided whether it cannot be seen from behind */
  paintModel(model: StoredModel, placement: Matrix, isOneSided = false) {
    const { context } = this;
    if (isOneSided) context.enable(context.CULL_FACE);
    this.drawModel(model, placement, 0);
    context.disable(context.CULL_FACE);
  }

  /** Has to come after everything that is not transparent. */
  paintGhost(model: StoredModel, placement: Matrix) {
    const { context } = this;
    // First only the distance, or the back would shine through the front.
    context.colorMask(false, false, false, false);
    this.drawModel(model, placement, 1);
    context.colorMask(true, true, true, true);
    context.depthFunc(context.LEQUAL);
    context.enable(context.BLEND);
    this.drawModel(model, placement, 1);
    context.disable(context.BLEND);
    context.depthFunc(context.LESS);
  }

  private drawModel(
    { corners, cornerCount }: StoredModel,
    placement: Matrix,
    ghostliness: number,
  ) {
    const { context, solid } = this;
    context.useProgram(solid.program);
    context.uniformMatrix4fv(solid.find("placement"), false, placement);
    context.uniform1f(solid.find("ghostliness"), ghostliness);
    context.bindVertexArray(corners);
    context.drawElements(
      context.TRIANGLES,
      cornerCount,
      context.UNSIGNED_INT,
      0,
    );
  }

  paintGlows(glows: readonly Glow[]) {
    const { context, glow } = this;
    context.useProgram(glow.program);
    context.enable(context.BLEND);
    context.depthMask(false);
    context.bindVertexArray(this.square);
    for (const { place, height = 0.02, size, color } of glows) {
      context.uniform4f(glow.find("place"), place.x, height, place.z, size);
      context.uniform4f(glow.find("color"), ...color);
      context.drawArrays(context.TRIANGLE_STRIP, 0, 4);
    }
    context.depthMask(true);
    context.disable(context.BLEND);
  }

  paintScreen(image: WebGLTexture, placement: Matrix, brightness: number) {
    const { context, screen } = this;
    context.useProgram(screen.program);
    context.uniformMatrix4fv(screen.find("placement"), false, placement);
    context.uniform4f(
      screen.find("area"),
      screenArea.width,
      screenArea.height,
      screenArea.bottom,
      0,
    );
    context.uniform2f(screen.find("depth"), screenArea.depth, screenArea.lean);
    context.uniform1f(screen.find("brightness"), brightness);
    context.bindTexture(context.TEXTURE_2D, image);
    context.bindVertexArray(this.square);
    context.drawArrays(context.TRIANGLE_STRIP, 0, 4);
  }
}
