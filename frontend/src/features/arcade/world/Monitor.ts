import type { ArcadeRenderer, Scene } from "./ArcadeRenderer";
import type { Covers } from "./Covers";
import {
  drawMonitor,
  pictureHeight,
  pictureWidth,
  type MonitorGame,
} from "./MonitorPicture";

const secondsPerGame = 6;
const changeSeconds = 0.7;

/** Shows the game that the player chose, or one after the other until then. */
export class Monitor {
  private readonly canvas = document.createElement("canvas");
  private previousImage: WebGLTexture;
  private image: WebGLTexture;
  private light: readonly [number, number, number] = [0.5, 0.3, 0.9];
  private wantedLight = this.light;

  private games: readonly MonitorGame[] = [];
  private index = 0;
  private isChosen = false;
  private isOutdated = true;
  private secondsShown = 0;
  /** From the previous image to the current one */
  private progress = 1;

  constructor(
    private readonly renderer: ArcadeRenderer,
    private readonly covers: Covers,
    private readonly wantsLessMotion: boolean,
  ) {
    this.canvas.width = pictureWidth;
    this.canvas.height = pictureHeight;
    this.previousImage = renderer.storeImage(this.canvas);
    this.image = renderer.storeImage(this.canvas);
    // Until then, the text has another font.
    void document.fonts
      ?.load('italic 900 40px "Barlow Condensed"')
      .then(() => this.refresh());
  }

  get gameCount(): number {
    return this.games.length;
  }

  get shownIndex(): number {
    return this.index;
  }

  getGame(index: number): MonitorGame | undefined {
    return this.games[index];
  }

  /** @param chosenSlug nothing as long as the player has not chosen a game */
  setGames(games: readonly MonitorGame[], chosenSlug: string | undefined) {
    const shownSlug = this.games[this.index]?.slug;
    this.games = games;
    const findIndex = (slug: string | undefined) =>
      games.findIndex((game) => game.slug === slug);
    const chosenIndex = findIndex(chosenSlug);
    this.isChosen = chosenIndex >= 0;
    const nextIndex = Math.max(
      0,
      this.isChosen ? chosenIndex : findIndex(shownSlug),
    );
    if (games[nextIndex]?.slug !== shownSlug) this.show(nextIndex);
    else {
      this.index = nextIndex;
      this.refresh();
    }
  }

  /** An image has arrived, for example. */
  refresh() {
    this.isOutdated = true;
  }

  private show(index: number) {
    this.index = index;
    this.secondsShown = 0;
    [this.previousImage, this.image] = [this.image, this.previousImage];
    this.progress = this.wantsLessMotion ? 1 : 0;
    this.isOutdated = true;
  }

  move(seconds: number) {
    this.secondsShown += seconds;
    if (
      !this.isChosen &&
      !this.wantsLessMotion &&
      this.games.length > 1 &&
      this.secondsShown > secondsPerGame
    ) {
      this.show((this.index + 1) % this.games.length);
    }
    if (this.isOutdated) this.redraw();
    this.progress = Math.min(1, this.progress + seconds / changeSeconds);
    const share = Math.min(1, seconds * 3);
    const [red, green, blue] = this.light;
    this.light = [
      red + (this.wantedLight[0] - red) * share,
      green + (this.wantedLight[1] - green) * share,
      blue + (this.wantedLight[2] - blue) * share,
    ];
  }

  private redraw() {
    this.isOutdated = false;
    const context = this.canvas.getContext("2d");
    if (!context) return;
    drawMonitor(context, this.covers, this.games, this.index);
    this.renderer.replaceImage(this.image, this.canvas);
    this.wantedLight = measureLight(this.canvas);
  }

  describe(): Scene["monitor"] {
    return {
      previousImage: this.previousImage,
      image: this.image,
      progress: this.progress,
      light: this.light,
    };
  }
}

/** In which color a picture shines into the hall. */
function measureLight(
  picture: HTMLCanvasElement,
): readonly [number, number, number] {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 4;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return [0.5, 0.3, 0.9];
  context.drawImage(picture, 0, 0, 8, 4);
  const { data: channels } = context.getImageData(0, 0, 8, 4);
  const sums: [number, number, number] = [0, 0, 0];
  for (let index = 0; index < channels.length; index += 4) {
    sums[0] += channels[index] ?? 0;
    sums[1] += channels[index + 1] ?? 0;
    sums[2] += channels[index + 2] ?? 0;
  }
  // Always about equally bright, only the color changes.
  const brightest = Math.max(...sums, 1);
  return [
    0.15 + (0.75 * sums[0]) / brightest,
    0.1 + (0.75 * sums[1]) / brightest,
    0.2 + (0.75 * sums[2]) / brightest,
  ];
}
