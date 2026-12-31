import type { HallModel } from "./Construction";
import { Graphics, type Program } from "./Graphics";
import { floor, placeOnMonitor, stage, type FloorPlace } from "./hall";
import {
  createFrustum,
  createParallelView,
  findPlace,
  isInFrustum,
  type Matrix,
  type Vector,
} from "./matrix";
import { cornerSizes, createMesh } from "./mesh";
import { portalMiddle, portalRadius } from "./portalGate";
import {
  finishProgram,
  floorProgram,
  glowProgram,
  growProgram,
  monitorProgram,
  occlusionProgram,
  particleProgram,
  portalProgram,
  shadowProgram,
  shrinkProgram,
  solidProgram,
} from "./shaders";
import { SkyPainter } from "./SkyPainter";
import { towardsSun } from "./surroundings";
import { numbersPerParticle } from "./Particles";

/** A model that is stored on the graphics card. */
export interface StoredModel {
  corners: WebGLVertexArrayObject;
  cornerCount: number;
  /** A ball around all of it, which tells whether it is in the picture */
  middle: Vector;
  radius: number;
}

interface Shadows {
  frame: WebGLFramebuffer;
  texture: WebGLTexture;
}

/** Something to paint on, whose picture can be used afterwards. */
interface Target {
  frame: WebGLFramebuffer;
  texture: WebGLTexture;
  width: number;
  height: number;
}

type Color = readonly [red: number, green: number, blue: number];

export interface PlacedModel {
  model: StoredModel;
  placement: Matrix;
}

export interface Glow {
  place: FloorPlace;
  height?: number;
  size: number;
  color: Color;
  /** Below 0, it is a shadow. */
  strength: number;
}

/** The camera, in all the forms that the programs need. */
export interface CameraView {
  matrix: Matrix;
  eye: Vector;
  forward: Vector;
  /** From the middle to the edge of the picture, one meter ahead */
  right: Vector;
  up: Vector;
  shift: readonly [number, number];
}

/** Everything that is visible at one moment. */
export interface Scene {
  view: CameraView;
  seconds: number;
  /** Always the same list, because its shadows are painted only once */
  hall: readonly PlacedModel[];
  /** What moves */
  models: PlacedModel[];
  /** Too far away for a shadow */
  distantModels: PlacedModel[];
  ghosts: PlacedModel[];
  glows: Glow[];
  particles: { numbers: Float32Array<ArrayBuffer>; count: number };
  portals: {
    placement: Matrix;
    /** Nothing if it leads nowhere. */
    image: WebGLTexture | undefined;
    isNear: boolean;
  }[];
  monitor: {
    previousImage: WebGLTexture;
    image: WebGLTexture;
    /** From 0, where only the previous image is visible, to 1 */
    progress: number;
    light: Color;
  };
  /** Where the player walks to, if they do */
  marker: FloorPlace | undefined;
}

/**
 * How much a device can do. Everything looks a little simpler with each step,
 * which follows if the pictures take longer on average, in seconds.
 */
export const qualities = [
  // For devices without a graphics card. Everybody else would see the pixels.
  {
    pixelRatio: 0.5,
    sampleCount: 0,
    glowSteps: 3,
    shadowSize: 512,
    hasOcclusion: false,
    slowestPicture: Number.POSITIVE_INFINITY,
  },
  {
    pixelRatio: 1,
    sampleCount: 0,
    glowSteps: 4,
    shadowSize: 1024,
    hasOcclusion: false,
    slowestPicture: 0.08,
  },
  {
    pixelRatio: 1.25,
    sampleCount: 2,
    glowSteps: 5,
    shadowSize: 2048,
    hasOcclusion: true,
    slowestPicture: 0.026,
  },
  {
    pixelRatio: 2,
    sampleCount: 4,
    glowSteps: 5,
    shadowSize: 2048,
    hasOcclusion: true,
    slowestPicture: 0.026,
  },
] as const;
export type Quality = (typeof qualities)[number];

/** How far the camera can see, in meters. */
export const visibleRange = { near: 0.3, far: 1000 } as const;
/** What the sun shines on: the whole floor with everything around it. */
const sunView = createParallelView([floor.x, 3, floor.z], towardsSun, 33);
const monitorColumns = 48;

/** Nothing if the browser has no WebGL, or is not allowed to use it. */
export function createRenderer(
  canvas: HTMLCanvasElement,
): ArcadeRenderer | undefined {
  const context = canvas.getContext("webgl2", {
    // The picture is painted somewhere else first, which smooths it as well.
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
  });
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
export class ArcadeRenderer extends Graphics {
  private readonly solid: Program;
  private readonly floor: Program;
  private readonly glow: Program;
  private readonly particle: Program;
  private readonly shadow: Program;
  private readonly occlusion: Program;
  private readonly monitor: Program;
  private readonly portal: Program;
  private readonly shrink: Program;
  private readonly grow: Program;
  private readonly finish: Program;

  private readonly particles: WebGLVertexArrayObject;
  private readonly particleBuffer: WebGLBuffer;
  private readonly monitorCorners: WebGLVertexArrayObject;
  private readonly emptyImage: WebGLTexture;
  private readonly sky: SkyPainter;
  /** What the program that paints right now can see */
  private frustum: Float32Array = createFrustum(sunView);

  /** Whether colors can be brighter than white. All newer devices can do it. */
  private readonly hasBrightColors: boolean;
  private quality: Quality = qualities[3];
  private width = 0;
  private height = 0;
  /** With several samples for each pixel, so that edges are smooth. */
  private smoothFrame: WebGLFramebuffer | undefined;
  private picture: Target | undefined;
  private shadows: Shadows | undefined;
  /** Only of the hall, which never moves */
  private hallShadows: Shadows | undefined;
  private hasHallShadows = false;
  private depths: WebGLTexture | undefined;
  private occlusionPicture: Target | undefined;
  private glows: Target[] = [];
  private disposals: (() => void)[] = [];

  constructor(context: WebGL2RenderingContext) {
    super(context);
    this.solid = this.createProgram(solidProgram);
    this.floor = this.createProgram(floorProgram);
    this.glow = this.createProgram(glowProgram);
    this.particle = this.createProgram(particleProgram);
    this.shadow = this.createProgram(shadowProgram);
    this.occlusion = this.createProgram(occlusionProgram);
    this.monitor = this.createProgram(monitorProgram);
    this.portal = this.createProgram(portalProgram);
    this.shrink = this.createProgram(shrinkProgram);
    this.grow = this.createProgram(growProgram);
    this.finish = this.createProgram(finishProgram);
    this.particleBuffer = context.createBuffer();
    this.particles = this.describeNumbers(this.particleBuffer, [4, 4]);
    this.monitorCorners = this.storeNumbers(createMonitorCorners(), [3, 2]);
    this.hasBrightColors =
      context.getExtension("EXT_color_buffer_float") !== null ||
      context.getExtension("EXT_color_buffer_half_float") !== null;
    this.emptyImage = this.storeImage(document.createElement("canvas"));
    this.sky = new SkyPainter(this, this.hasBrightColors);
  }

  storeModel(model: HallModel): StoredModel {
    const { corners, order, middle, radius } = createMesh(model);
    return {
      corners: this.storeNumbers(corners, cornerSizes, order),
      cornerCount: order.length,
      middle,
      radius,
    };
  }

  /** @param feet where something stands in the clouds */
  setCloudFeet(feet: readonly Vector[]) {
    this.sky.setFeet(feet);
  }

  /** @param width in real pixels, like the height */
  resize(width: number, height: number, quality: Quality) {
    if (
      this.width === width &&
      this.height === height &&
      this.quality === quality
    )
      return;
    this.width = width;
    this.height = height;
    this.quality = quality;
    for (const dispose of this.disposals) dispose();
    this.disposals = [];

    this.picture = this.createTarget(width, height);
    this.depths = this.addDepths(width, height);
    this.smoothFrame =
      quality.sampleCount > 0
        ? this.createSmoothFrame(width, height, quality.sampleCount)
        : undefined;
    this.occlusionPicture = quality.hasOcclusion
      ? this.createTarget(Math.ceil(width / 2), Math.ceil(height / 2))
      : undefined;
    this.shadows = this.createShadows(quality.shadowSize);
    this.hallShadows = this.createShadows(quality.shadowSize);
    this.hasHallShadows = false;
    this.glows = [];
    for (let step = 1; step <= quality.glowSteps; step++) {
      this.glows.push(
        this.createTarget(
          Math.max(2, width >> step),
          Math.max(2, height >> step),
        ),
      );
    }
  }

  private createTarget(width: number, height: number): Target {
    const { context } = this;
    const texture = context.createTexture();
    context.bindTexture(context.TEXTURE_2D, texture);
    context.texImage2D(
      context.TEXTURE_2D,
      0,
      this.hasBrightColors ? context.RGBA16F : context.RGBA8,
      width,
      height,
      0,
      context.RGBA,
      this.hasBrightColors ? context.HALF_FLOAT : context.UNSIGNED_BYTE,
      null,
    );
    context.texParameteri(
      context.TEXTURE_2D,
      context.TEXTURE_MIN_FILTER,
      context.LINEAR,
    );
    this.keepInsideImage();
    const frame = context.createFramebuffer();
    context.bindFramebuffer(context.FRAMEBUFFER, frame);
    context.framebufferTexture2D(
      context.FRAMEBUFFER,
      context.COLOR_ATTACHMENT0,
      context.TEXTURE_2D,
      texture,
      0,
    );
    this.disposals.push(() => {
      context.deleteTexture(texture);
      context.deleteFramebuffer(frame);
    });
    return { frame, texture, width, height };
  }

  /** The distance of every pixel, for the frame that is bound right now. */
  private addDepths(width: number, height: number): WebGLTexture {
    const { context } = this;
    const depths = context.createTexture();
    context.bindTexture(context.TEXTURE_2D, depths);
    context.texImage2D(
      context.TEXTURE_2D,
      0,
      context.DEPTH_COMPONENT24,
      width,
      height,
      0,
      context.DEPTH_COMPONENT,
      context.UNSIGNED_INT,
      null,
    );
    for (const filter of [
      context.TEXTURE_MIN_FILTER,
      context.TEXTURE_MAG_FILTER,
    ]) {
      context.texParameteri(context.TEXTURE_2D, filter, context.NEAREST);
    }
    this.keepInsideImage();
    context.framebufferTexture2D(
      context.FRAMEBUFFER,
      context.DEPTH_ATTACHMENT,
      context.TEXTURE_2D,
      depths,
      0,
    );
    this.disposals.push(() => context.deleteTexture(depths));
    return depths;
  }

  private createShadows(size: number): Shadows {
    const { context } = this;
    const frame = context.createFramebuffer();
    context.bindFramebuffer(context.FRAMEBUFFER, frame);
    const texture = this.addDepths(size, size);
    // Then the graphics card compares and smooths in one step.
    context.texParameteri(
      context.TEXTURE_2D,
      context.TEXTURE_COMPARE_MODE,
      context.COMPARE_REF_TO_TEXTURE,
    );
    for (const filter of [
      context.TEXTURE_MIN_FILTER,
      context.TEXTURE_MAG_FILTER,
    ]) {
      context.texParameteri(context.TEXTURE_2D, filter, context.LINEAR);
    }
    context.drawBuffers([context.NONE]);
    context.readBuffer(context.NONE);
    this.disposals.push(() => context.deleteFramebuffer(frame));
    return { frame, texture };
  }

  private createSmoothFrame(
    width: number,
    height: number,
    sampleCount: number,
  ): WebGLFramebuffer | undefined {
    const { context } = this;
    const frame = context.createFramebuffer();
    context.bindFramebuffer(context.FRAMEBUFFER, frame);
    this.addBuffer(
      context.COLOR_ATTACHMENT0,
      this.hasBrightColors ? context.RGBA16F : context.RGBA8,
      width,
      height,
      sampleCount,
    );
    this.addBuffer(
      context.DEPTH_ATTACHMENT,
      context.DEPTH_COMPONENT24,
      width,
      height,
      sampleCount,
    );
    this.disposals.push(() => context.deleteFramebuffer(frame));
    return frame;
  }

  private addBuffer(
    attachment: number,
    format: number,
    width: number,
    height: number,
    sampleCount: number,
  ) {
    const { context } = this;
    const buffer = context.createRenderbuffer();
    context.bindRenderbuffer(context.RENDERBUFFER, buffer);
    context.renderbufferStorageMultisample(
      context.RENDERBUFFER,
      sampleCount,
      format,
      width,
      height,
    );
    context.framebufferRenderbuffer(
      context.FRAMEBUFFER,
      attachment,
      context.RENDERBUFFER,
      buffer,
    );
    this.disposals.push(() => context.deleteRenderbuffer(buffer));
  }

  paint(scene: Scene) {
    const { context, picture } = this;
    if (!picture) return;
    context.enable(context.DEPTH_TEST);
    context.disable(context.BLEND);
    this.paintShadows(scene);

    this.startPainting(
      this.smoothFrame ?? picture.frame,
      picture.width,
      picture.height,
    );
    this.paintHall(scene);
    this.paintGlows(scene);
    this.paintGhosts(scene);
    this.paintParticles(scene, picture.height);

    if (this.smoothFrame) {
      context.bindFramebuffer(context.READ_FRAMEBUFFER, this.smoothFrame);
      context.bindFramebuffer(context.DRAW_FRAMEBUFFER, picture.frame);
      const { width, height } = picture;
      context.blitFramebuffer(
        0,
        0,
        width,
        height,
        0,
        0,
        width,
        height,
        context.COLOR_BUFFER_BIT | context.DEPTH_BUFFER_BIT,
        context.NEAREST,
      );
    }
    context.disable(context.DEPTH_TEST);
    this.paintOcclusion(scene.view);
    this.finishPicture(picture);
  }

  /** Once from the sun, to find out what it does not reach. */
  private paintShadows({ hall, models }: Scene) {
    const { context, shadows, hallShadows, quality } = this;
    if (!shadows || !hallShadows) return;
    const size = quality.shadowSize;
    const { program, find } = this.shadow;
    context.useProgram(program);
    context.uniformMatrix4fv(find("camera"), false, sunView);
    this.frustum = createFrustum(sunView);
    if (!this.hasHallShadows) {
      this.startPainting(hallShadows.frame, size, size);
      for (const model of hall) this.drawModel(find, model);
      this.hasHallShadows = true;
    }
    this.startPainting(shadows.frame, size, size);
    context.bindFramebuffer(context.READ_FRAMEBUFFER, hallShadows.frame);
    context.blitFramebuffer(
      0,
      0,
      size,
      size,
      0,
      0,
      size,
      size,
      context.DEPTH_BUFFER_BIT,
      context.NEAREST,
    );
    for (const model of models) this.drawModel(find, model);
  }

  private paintOcclusion({ right, up, shift }: CameraView) {
    const { context, occlusionPicture, depths } = this;
    if (!occlusionPicture || !depths) return;
    const { frame, width, height } = occlusionPicture;
    context.bindFramebuffer(context.FRAMEBUFFER, frame);
    context.viewport(0, 0, width, height);
    const { program, find } = this.occlusion;
    context.useProgram(program);
    context.uniform2f(
      find("halfSize"),
      Math.hypot(...right),
      Math.hypot(...up),
    );
    context.uniform2f(find("shift"), ...shift);
    context.uniform2f(find("range"), visibleRange.near, visibleRange.far);
    this.setImage(find("depths"), depths, 0);
    this.drawSquare();
  }

  private startPainting(
    frame: WebGLFramebuffer | null,
    width: number,
    height: number,
  ) {
    const { context } = this;
    context.bindFramebuffer(context.FRAMEBUFFER, frame);
    context.viewport(0, 0, width, height);
    context.clear(context.DEPTH_BUFFER_BIT);
  }

  private use({ program, find }: Program, view: CameraView, seconds: number) {
    const { context } = this;
    context.useProgram(program);
    context.uniformMatrix4fv(find("camera"), false, view.matrix);
    context.uniform3f(find("eye"), ...view.eye);
    context.uniform1f(find("time"), seconds);
    this.frustum = createFrustum(view.matrix);
    return find;
  }

  /** For everything that the sun shines on. */
  private setShadows(find: Program["find"]) {
    this.context.uniformMatrix4fv(find("sunView"), false, sunView);
    this.setImage(
      find("shadowMap"),
      this.shadows?.texture ?? this.emptyImage,
      2,
    );
  }

  private paintHall(scene: Scene) {
    const { context } = this;
    const { view, hall, models, distantModels } = scene;
    const { portals, monitor, seconds } = scene;
    let find = this.use(this.solid, view, seconds);
    context.uniform1f(find("ghostliness"), 0);
    context.uniform3f(find("monitorLight"), ...monitor.light);
    this.setShadows(find);
    // What is close hides the rest, which then costs almost nothing.
    for (const model of sortByDistance(models, view.eye)) {
      this.drawModel(find, model);
    }
    // Robots can wear hats that are open below. Everything else is closed, so
    // that nobody can see the triangles that look away.
    context.enable(context.CULL_FACE);
    for (const model of sortByDistance(hall, view.eye)) {
      this.drawModel(find, model);
    }
    for (const model of distantModels) this.drawModel(find, model);

    context.disable(context.CULL_FACE);

    find = this.use(this.monitor, view, seconds);
    context.uniform1f(find("progress"), monitor.progress);
    this.setImage(find("previousImage"), monitor.previousImage, 0);
    this.setImage(find("image"), monitor.image, 1);
    context.bindVertexArray(this.monitorCorners);
    context.drawArrays(context.TRIANGLE_STRIP, 0, (monitorColumns + 1) * 2);

    find = this.use(this.portal, view, seconds);
    context.uniform2f(find("size"), portalMiddle, portalRadius);
    for (const { placement, image, isNear } of portals) {
      context.uniformMatrix4fv(find("placement"), false, placement);
      context.uniform1f(find("isOpen"), image ? 1 : 0);
      context.uniform1f(find("isNear"), isNear ? 1 : 0);
      this.setImage(find("image"), image ?? this.emptyImage, 0);
      this.drawSquare();
    }

    this.paintFloor(scene);

    // Last, because most of it is behind something else.
    this.sky.paint(view, seconds);
  }

  private paintFloor({ view, seconds, monitor, marker }: Scene) {
    const { context } = this;
    const find = this.use(this.floor, view, seconds);
    context.uniform3f(find("area"), floor.x, floor.z, floor.radius);
    context.uniform3f(find("stage"), stage.x, stage.z, stage.radius);
    context.uniform3f(
      find("marker"),
      marker?.x ?? 0,
      marker?.z ?? 0,
      marker ? 1 : 0,
    );
    context.uniform3f(find("monitorLight"), ...monitor.light);
    this.setShadows(find);
    this.drawSquare();
  }

  private paintGlows({ glows, view, seconds }: Scene) {
    const { context } = this;
    const find = this.use(this.glow, view, seconds);
    context.enable(context.BLEND);
    context.depthMask(false);
    for (const { place, height = 0.02, size, color, strength } of glows) {
      if (strength < 0) {
        context.blendFunc(context.SRC_ALPHA, context.ONE_MINUS_SRC_ALPHA);
      } else context.blendFunc(context.SRC_ALPHA, context.ONE);
      context.uniform4f(find("place"), place.x, height, place.z, size);
      context.uniform4f(find("color"), ...color, Math.abs(strength));
      this.drawSquare();
    }
    context.depthMask(true);
    context.disable(context.BLEND);
  }

  private paintGhosts({ ghosts, view, seconds }: Scene) {
    const { context } = this;
    const find = this.use(this.solid, view, seconds);
    context.uniform1f(find("ghostliness"), 1);
    this.setShadows(find);
    context.blendFunc(context.SRC_ALPHA, context.ONE_MINUS_SRC_ALPHA);
    for (const ghost of ghosts) {
      // First only the distance, or the back would shine through the front.
      context.colorMask(false, false, false, false);
      this.drawModel(find, ghost);
      context.colorMask(true, true, true, true);
      context.depthFunc(context.LEQUAL);
      context.enable(context.BLEND);
      this.drawModel(find, ghost);
      context.disable(context.BLEND);
      context.depthFunc(context.LESS);
    }
  }

  private paintParticles(
    { particles, view, seconds }: Scene,
    pictureHeight: number,
  ) {
    if (particles.count === 0) return;
    const { context } = this;
    context.bindBuffer(context.ARRAY_BUFFER, this.particleBuffer);
    context.bufferData(
      context.ARRAY_BUFFER,
      particles.numbers,
      context.DYNAMIC_DRAW,
      0,
      particles.count * numbersPerParticle,
    );
    const find = this.use(this.particle, view, seconds);
    context.uniform1f(find("pixelSize"), pictureHeight);
    context.enable(context.BLEND);
    context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA);
    context.depthMask(false);
    context.bindVertexArray(this.particles);
    context.drawArrays(context.POINTS, 0, particles.count);
    context.depthMask(true);
    context.disable(context.BLEND);
  }

  /** Lets everything glow that is brighter than white. */
  private finishPicture(picture: Target) {
    const { context, glows } = this;
    const { program: shrink, find: findForShrink } = this.shrink;
    context.useProgram(shrink);
    let source = picture;
    for (const target of glows) {
      this.startPainting(target.frame, target.width, target.height);
      this.setImage(findForShrink("image"), source.texture, 0);
      context.uniform2f(
        findForShrink("texel"),
        1 / source.width,
        1 / source.height,
      );
      context.uniform1f(
        findForShrink("threshold"),
        // Without brighter colors, white has to be enough.
        source !== picture ? 0 : this.hasBrightColors ? 1.1 : 0.9,
      );
      this.drawSquare();
      source = target;
    }

    const { program: grow, find: findForGrow } = this.grow;
    context.useProgram(grow);
    context.enable(context.BLEND);
    context.blendFunc(context.ONE, context.ONE);
    for (let step = glows.length - 1; step > 0; step--) {
      const from = glows[step];
      const target = glows[step - 1];
      if (!from || !target) continue;
      context.bindFramebuffer(context.FRAMEBUFFER, target.frame);
      context.viewport(0, 0, target.width, target.height);
      this.setImage(findForGrow("image"), from.texture, 0);
      context.uniform2f(findForGrow("texel"), 1 / from.width, 1 / from.height);
      this.drawSquare();
    }
    context.disable(context.BLEND);

    const { program: finish, find: findForFinish } = this.finish;
    context.useProgram(finish);
    this.startPainting(null, picture.width, picture.height);
    this.setImage(findForFinish("image"), picture.texture, 0);
    context.uniform1f(
      findForFinish("hasOcclusion"),
      this.occlusionPicture ? 1 : 0,
    );
    this.setImage(
      findForFinish("occlusion"),
      this.occlusionPicture?.texture ?? this.emptyImage,
      2,
    );
    this.setImage(
      findForFinish("glow"),
      glows[0]?.texture ?? this.emptyImage,
      1,
    );
    this.drawSquare();
  }

  private drawModel(find: Program["find"], { model, placement }: PlacedModel) {
    if (!isInFrustum(this.frustum, placement, model)) return;
    const { context } = this;
    context.uniformMatrix4fv(find("placement"), false, placement);
    context.bindVertexArray(model.corners);
    context.drawElements(
      context.TRIANGLES,
      model.cornerCount,
      context.UNSIGNED_INT,
      0,
    );
  }
}

/** The closest ones first */
export function sortByDistance(
  models: readonly PlacedModel[],
  eye: Vector,
): PlacedModel[] {
  return models
    .map((placedModel) => {
      const [x, y, z] = findPlace(
        placedModel.placement,
        placedModel.model.middle,
      );
      const distance = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
      return { placedModel, distance };
    })
    .sort((first, second) => first.distance - second.distance)
    .map(({ placedModel }) => placedModel);
}

function createMonitorCorners(): Float32Array<ArrayBuffer> {
  const corners: number[] = [];
  for (let column = 0; column <= monitorColumns; column++) {
    for (const alongHeight of [0, 1]) {
      const alongWidth = column / monitorColumns;
      corners.push(
        ...placeOnMonitor(alongWidth, alongHeight),
        alongWidth,
        1 - alongHeight,
      );
    }
  }
  return new Float32Array(corners);
}
