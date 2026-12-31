import type { Covers, ShownGame } from "./Covers";

export interface MonitorGame extends ShownGame {
  /** For example how many can play */
  details: string;
}

export const pictureWidth = 1600;
export const pictureHeight = 672;

const stripCount = 7;
const gap = 18;
const margin = 56;
const tileWidth =
  (pictureWidth - 2 * margin - (stripCount - 1) * gap) / stripCount;
const tileHeight = Math.round((tileWidth * 9) / 16);
const stripTop = pictureHeight - margin + 8 - tileHeight;

/**
 * The games in the strip, with the chosen one in the middle if possible.
 *
 * @returns the index of the first and the index after the last one
 */
export function findStrip(
  gameCount: number,
  chosenIndex: number,
): readonly [start: number, end: number] {
  const start = Math.max(
    0,
    Math.min(gameCount - stripCount, chosenIndex - Math.floor(stripCount / 2)),
  );
  return [start, Math.min(gameCount, start + stripCount)];
}

const getTileLeft = (place: number) => margin + place * (tileWidth + gap);

/**
 * Which game somebody points at. Nothing if it is not one in the strip.
 *
 * @param alongWidth from 0 to 1, from the left to the right
 * @param alongHeight from 0 to 1, from the bottom to the top
 */
export function findGameOnPicture(
  gameCount: number,
  chosenIndex: number,
  { alongWidth, alongHeight }: { alongWidth: number; alongHeight: number },
): number | undefined {
  const x = alongWidth * pictureWidth;
  const y = (1 - alongHeight) * pictureHeight;
  if (y < stripTop || y > stripTop + tileHeight) return undefined;
  const [start, end] = findStrip(gameCount, chosenIndex);
  for (let index = start; index < end; index++) {
    const left = getTileLeft(index - start);
    if (x >= left && x <= left + tileWidth) return index;
  }
  return undefined;
}

/** One game as large as the monitor, and the ones next to it below. */
export function drawMonitor(
  context: CanvasRenderingContext2D,
  covers: Covers,
  games: readonly MonitorGame[],
  chosenIndex: number,
) {
  context.fillStyle = "#12072b";
  context.fillRect(0, 0, pictureWidth, pictureHeight);
  const game = games[chosenIndex];
  if (!game) return;
  covers.draw(context, game, [0, 0, pictureWidth, pictureHeight]);

  // Dark enough for the text, whatever is on the image
  const shade = context.createLinearGradient(0, 0, pictureWidth * 0.75, 0);
  shade.addColorStop(0, "#0b0523e6");
  shade.addColorStop(0.5, "#0b052399");
  shade.addColorStop(1, "#0b052300");
  context.fillStyle = shade;
  context.fillRect(0, 0, pictureWidth, pictureHeight);
  const lowerShade = context.createLinearGradient(
    0,
    pictureHeight * 0.45,
    0,
    pictureHeight,
  );
  lowerShade.addColorStop(0, "#0b052300");
  lowerShade.addColorStop(0.6, "#0b0523d9");
  context.fillStyle = lowerShade;
  context.fillRect(0, 0, pictureWidth, pictureHeight);

  context.textAlign = "left";
  context.textBaseline = "alphabetic";
  context.fillStyle = "#63ffcf";
  context.font = '800 44px "Barlow Condensed", sans-serif';
  context.fillText(`${chosenIndex + 1} / ${games.length}`, margin, 96);
  context.fillStyle = "#ffffff";
  drawInOneLine(context, game.name.toUpperCase(), margin, 246, 150);
  context.fillStyle = "#ffe23f";
  context.font = 'italic 800 54px "Barlow Condensed", sans-serif';
  context.fillText(game.details, margin, 322);

  const [start, end] = findStrip(games.length, chosenIndex);
  games.slice(start, end).forEach((neighbor, place) => {
    const left = getTileLeft(place);
    const isChosen = start + place === chosenIndex;
    context.fillStyle = isChosen ? "#ffe23f" : "#aa77ff66";
    const border = isChosen ? 7 : 3;
    context.fillRect(
      left - border,
      stripTop - border,
      tileWidth + 2 * border,
      tileHeight + 2 * border,
    );
    covers.draw(context, neighbor, [left, stripTop, tileWidth, tileHeight]);
    if (isChosen) return;
    context.fillStyle = "#0b052366";
    context.fillRect(left, stripTop, tileWidth, tileHeight);
  });
}

function drawInOneLine(
  context: CanvasRenderingContext2D,
  text: string,
  left: number,
  baseline: number,
  largestSize: number,
) {
  const setSize = (size: number) => {
    context.font = `italic 900 ${size}px "Barlow Condensed", sans-serif`;
  };
  setSize(largestSize);
  const width = context.measureText(text).width;
  const available = pictureWidth - 2 * margin;
  if (width > available) setSize((largestSize * available) / width);
  context.fillText(text, left, baseline);
}
