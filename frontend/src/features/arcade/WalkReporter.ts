import type { ArcadeWalk } from "../../api/hub";

/** Turning around quickly must not flood the hub. */
const shortestPauseMs = 150;

/** Tells the hub where the player walks: one after the other, and only the newest. */
export class WalkReporter {
  private isDue = false;
  private isRunning = false;

  constructor(
    /** Asked at the last moment, because the player keeps walking. */
    private readonly describeWalk: () => ArcadeWalk,
    private readonly send: (walk: ArcadeWalk) => Promise<void>,
  ) {}

  async report() {
    this.isDue = true;
    if (this.isRunning) return;
    this.isRunning = true;
    while (this.isDue) {
      this.isDue = false;
      await Promise.all([
        // If it does not arrive, the next connection makes up for it.
        this.send(this.describeWalk()).catch(() => undefined),
        new Promise((resolve) => window.setTimeout(resolve, shortestPauseMs)),
      ]);
    }
    this.isRunning = false;
  }
}
