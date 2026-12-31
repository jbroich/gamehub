import { createImageUrl } from "../../../api/hub";

/** What the arcade has to know about a game to show it. */
export interface ShownGame {
  slug: string;
  name: string;
  hasImage: boolean;
}

/** So that a large catalog does not fill the memory. */
const maxImages = 60;

const placeholderColors = [
  ["#7234f5", "#2b0d5d"],
  ["#ff2e67", "#440f4c"],
  ["#23b8f0", "#1a0d39"],
] as const;

/** Loads the images of games once somebody can see them. */
export class Covers {
  /** The one that was used last is the last one. Nothing until it is loaded. */
  private readonly images = new Map<string, HTMLImageElement | undefined>();

  constructor(private readonly handleLoaded: (slug: string) => void) {}

  /** Fills an area with the image, or with the first letter of the name. */
  draw(
    context: CanvasRenderingContext2D,
    game: ShownGame,
    [left, top, width, height]: readonly [number, number, number, number],
  ) {
    const image = this.find(game);
    if (!image) {
      drawFirstLetter(context, game, [left, top, width, height]);
      return;
    }
    // Fills all of it, whatever shape the image has.
    const scale = Math.max(
      width / image.naturalWidth,
      height / image.naturalHeight,
    );
    const visibleWidth = width / scale;
    const visibleHeight = height / scale;
    context.drawImage(
      image,
      (image.naturalWidth - visibleWidth) / 2,
      (image.naturalHeight - visibleHeight) / 2,
      visibleWidth,
      visibleHeight,
      left,
      top,
      width,
      height,
    );
  }

  private find({ slug, hasImage }: ShownGame): HTMLImageElement | undefined {
    if (!hasImage) return undefined;
    if (this.images.has(slug)) {
      const image = this.images.get(slug);
      this.images.delete(slug);
      this.images.set(slug, image);
      return image;
    }
    this.images.set(slug, undefined);
    void this.load(slug);
    const oldestSlug = this.images.keys().next().value;
    if (this.images.size > maxImages && oldestSlug !== undefined) {
      this.images.delete(oldestSlug);
    }
    return undefined;
  }

  private async load(slug: string) {
    const image = new Image();
    image.src = createImageUrl(slug);
    try {
      await image.decode();
    } catch {
      // The first letter is good enough.
      return;
    }
    if (!this.images.has(slug) || image.naturalWidth === 0) return;
    this.images.set(slug, image);
    this.handleLoaded(slug);
  }
}

/** For a game without an image, like `GameImage` does it. */
function drawFirstLetter(
  context: CanvasRenderingContext2D,
  { slug, name }: ShownGame,
  [left, top, width, height]: readonly [number, number, number, number],
) {
  const sum = [...slug].reduce(
    (letters, letter) => letters + letter.charCodeAt(0),
    0,
  );
  const [from, to] =
    placeholderColors[sum % placeholderColors.length] ?? placeholderColors[0];
  const gradient = context.createLinearGradient(
    left,
    top,
    left + width,
    top + height,
  );
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  context.fillStyle = gradient;
  context.fillRect(left, top, width, height);
  context.fillStyle = "#faf8ff";
  context.font = `italic 900 ${height * 0.6}px "Barlow Condensed", sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(
    [...name][0]?.toUpperCase() ?? "",
    left + width / 2,
    top + height * 0.54,
  );
}
