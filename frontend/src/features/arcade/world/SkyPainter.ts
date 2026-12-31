import type { CameraView } from "./ArcadeRenderer";
import {
  createSeaGrid,
  describeClouds,
  numbersPerCloud,
  placeClouds,
} from "./clouds";
import {
  billowHeightProgram,
  billowProgram,
  billowSize,
  cloudProgram,
  seaProgram,
  skyProgram,
} from "./cloudShaders";
import type { Graphics, Program } from "./Graphics";
import cloudPicturesUrl from "./images/clouds.webp";
import type { Vector } from "./matrix";

/** Paints everything above and below the arcade: the sky and all clouds. */
export class SkyPainter {
  private readonly sky: Program;
  private readonly sea: Program;
  private readonly cloud: Program;
  private readonly billows: WebGLTexture;
  private readonly seaCorners: WebGLVertexArrayObject;
  private readonly seaCornerCount: number;
  private readonly cloudBuffer: WebGLBuffer;
  private readonly cloudCorners: WebGLVertexArrayObject;
  private clouds = placeClouds([]);
  /** Nothing until the browser has loaded them. */
  private pictures: WebGLTexture | undefined;

  constructor(
    private readonly graphics: Graphics,
    private readonly hasBrightColors: boolean,
  ) {
    this.sky = graphics.createProgram(skyProgram);
    this.sea = graphics.createProgram(seaProgram);
    this.cloud = graphics.createProgram(cloudProgram);
    this.billows = this.createBillows();
    const { corners, order } = createSeaGrid();
    this.seaCorners = graphics.storeNumbers(corners, [2], order);
    this.seaCornerCount = order.length;
    this.cloudBuffer = graphics.context.createBuffer();
    this.cloudCorners = this.describeCloudCorners();
    const image = new Image();
    image.onload = () => {
      this.pictures = graphics.storeImage(image);
    };
    image.src = cloudPicturesUrl;
  }

  /** @param feet where something stands in the clouds */
  setFeet(feet: readonly Vector[]) {
    this.clouds = placeClouds(feet);
  }

  /** Four corners for every cloud, and seven numbers that they share */
  private describeCloudCorners(): WebGLVertexArrayObject {
    const { context } = this.graphics;
    const corners = this.graphics.storeNumbers(
      new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
      [2],
    );
    context.bindVertexArray(corners);
    context.bindBuffer(context.ARRAY_BUFFER, this.cloudBuffer);
    for (const [location, size, offset] of [
      [1, 4, 0],
      [2, 3, 4],
    ] as const) {
      context.enableVertexAttribArray(location);
      context.vertexAttribPointer(
        location,
        size,
        context.FLOAT,
        false,
        numbersPerCloud * 4,
        offset * 4,
      );
      context.vertexAttribDivisor(location, 1);
    }
    context.bindVertexArray(null);
    return corners;
  }

  /** The pattern of the clouds is calculated once by the graphics card. */
  private createBillows(): WebGLTexture {
    const { graphics } = this;
    const heights = this.paintTexture(
      graphics.createProgram(billowHeightProgram),
    );
    const program = graphics.createProgram(billowProgram);
    const billows = this.paintTexture(program, (find) =>
      graphics.setImage(find("heights"), heights, 0),
    );
    graphics.context.deleteTexture(heights);
    return billows;
  }

  private paintTexture(
    { program, find }: Program,
    prepare: (find: Program["find"]) => void = () => undefined,
  ): WebGLTexture {
    const { context } = this.graphics;
    const texture = context.createTexture();
    context.bindTexture(context.TEXTURE_2D, texture);
    context.texImage2D(
      context.TEXTURE_2D,
      0,
      this.hasBrightColors ? context.RGBA16F : context.RGBA8,
      billowSize,
      billowSize,
      0,
      context.RGBA,
      this.hasBrightColors ? context.HALF_FLOAT : context.UNSIGNED_BYTE,
      null,
    );
    context.texParameteri(
      context.TEXTURE_2D,
      context.TEXTURE_MIN_FILTER,
      context.LINEAR_MIPMAP_LINEAR,
    );
    const frame = context.createFramebuffer();
    context.bindFramebuffer(context.FRAMEBUFFER, frame);
    context.framebufferTexture2D(
      context.FRAMEBUFFER,
      context.COLOR_ATTACHMENT0,
      context.TEXTURE_2D,
      texture,
      0,
    );
    context.viewport(0, 0, billowSize, billowSize);
    context.disable(context.DEPTH_TEST);
    context.disable(context.BLEND);
    context.useProgram(program);
    prepare(find);
    this.graphics.drawSquare();
    context.bindFramebuffer(context.FRAMEBUFFER, null);
    context.deleteFramebuffer(frame);
    context.bindTexture(context.TEXTURE_2D, texture);
    context.generateMipmap(context.TEXTURE_2D);
    return texture;
  }

  paint(view: CameraView, seconds: number) {
    const { graphics } = this;
    const { context } = graphics;
    const start = ({ program, find }: Program) => {
      context.useProgram(program);
      context.uniformMatrix4fv(find("camera"), false, view.matrix);
      context.uniform3f(find("eye"), ...view.eye);
      context.uniform1f(find("time"), seconds);
      graphics.setImage(find("billows"), this.billows, 0);
      return find;
    };
    start(this.sea);
    context.bindVertexArray(this.seaCorners);
    context.drawElements(
      context.TRIANGLES,
      this.seaCornerCount,
      context.UNSIGNED_INT,
      0,
    );

    const find = start(this.sky);
    context.uniform3f(find("forward"), ...view.forward);
    context.uniform3f(find("right"), ...view.right);
    context.uniform3f(find("up"), ...view.up);
    context.uniform2f(find("shift"), ...view.shift);
    graphics.drawSquare();

    if (this.pictures) this.paintClouds(start(this.cloud), view, seconds);
  }

  private paintClouds(
    find: Program["find"],
    view: CameraView,
    seconds: number,
  ) {
    const { graphics, clouds, pictures } = this;
    if (!pictures) return;
    const { context } = graphics;
    graphics.setImage(find("image"), pictures, 0);
    context.bindBuffer(context.ARRAY_BUFFER, this.cloudBuffer);
    context.bufferData(
      context.ARRAY_BUFFER,
      describeClouds(clouds, seconds, view.eye),
      context.DYNAMIC_DRAW,
    );
    context.enable(context.BLEND);
    context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA);
    context.depthMask(false);
    context.bindVertexArray(this.cloudCorners);
    context.drawArraysInstanced(context.TRIANGLE_STRIP, 0, 4, clouds.length);
    context.depthMask(true);
    context.disable(context.BLEND);
  }
}
