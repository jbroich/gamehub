const turn = Math.PI * 2;
const wrapAngle = (angle: number) =>
  Math.atan2(Math.sin(angle), Math.cos(angle));

/** Keep drag, idle movement and a full turn on one continuous timeline. */
export class Orbit {
  yaw = 0;
  pitch = 0;
  time = 0;
  gazeX = 0;
  gazeY = 0;
  charge = 0;
  private targetX = 0;
  private targetY = 0;
  private spin?: { yaw: number; pitch: number; start: number };

  look(x: number, y: number) {
    this.targetX = x;
    this.targetY = y;
  }
  rotate(yaw: number, pitch: number) {
    this.spin = undefined;
    this.charge = 0;
    this.yaw = wrapAngle(yaw);
    this.pitch = Math.max(-0.61, Math.min(0.61, pitch));
  }
  turnAround() {
    if (this.spin) return;
    this.spin = { yaw: this.yaw, pitch: this.pitch, start: this.time };
  }
  reset() {
    this.rotate(0, 0);
    this.look(0, 0);
    this.gazeX = this.gazeY = 0;
  }
  advance(seconds: number) {
    const smoothing = 1 - Math.exp(-seconds * 19);
    this.gazeX += (this.targetX - this.gazeX) * smoothing;
    this.gazeY += (this.targetY - this.gazeY) * smoothing;
    this.time += seconds;
    if (!this.spin) return;
    const progress = Math.min(1, (this.time - this.spin.start) / 1.32);
    const easing = progress * progress * (3 - 2 * progress);
    this.yaw = this.spin.yaw + (turn - this.spin.yaw) * easing;
    this.pitch = this.spin.pitch * (1 - easing);
    this.charge = Math.sin(Math.PI * progress) ** 2;
    if (progress === 1) this.rotate(0, 0);
  }
}
