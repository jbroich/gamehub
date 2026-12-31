import type { CameraView } from "./ArcadeRenderer";
import type { Graphics, Program } from "./Graphics";
import { skyProgram } from "./skyShader";

/** Paints what is behind everything else: the sky, its planets and the mist. */
export class SkyPainter {
  private readonly sky: Program;

  constructor(private readonly graphics: Graphics) {
    this.sky = graphics.createProgram(skyProgram);
  }

  paint({ forward, right, up, shift, eye }: CameraView, seconds: number) {
    const { context } = this.graphics;
    const { program, find } = this.sky;
    context.useProgram(program);
    context.uniform3f(find("forward"), ...forward);
    context.uniform3f(find("right"), ...right);
    context.uniform3f(find("up"), ...up);
    context.uniform2f(find("shift"), ...shift);
    context.uniform3f(find("eye"), ...eye);
    context.uniform1f(find("time"), seconds);
    this.graphics.drawSquare();
  }
}
