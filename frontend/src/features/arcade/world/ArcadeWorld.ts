import {
  createImageUrl,
  type ArcadeDetails,
  type ArcadeWalk,
  type CatalogGame,
  type Look,
} from "../../../api/hub";
import { buildRobot, ground } from "../../catalog/robot/model";
import type { ArcadeRenderer, Glow, StoredModel } from "./ArcadeRenderer";
import {
  assignStagePlaces,
  calculateHallLength,
  findGameInReach,
  keepInHall,
  measureDistance,
  placeGames,
  placeOnStage,
  stage,
  type FloorPlace,
  type GamePlace,
} from "./hall";
import {
  createPerspective,
  createPlacement,
  createView,
  multiply,
  project,
  type Matrix,
  type Vector,
} from "./matrix";
import { accentColors, buildMachine, buildWalls } from "./meshes";
import { findFurthestPlace, Walker } from "./Walker";

/** Enough for robots that are only a part of the picture. */
const robotFineness = 0.5;
const robotSize = 0.62;
/** Robots float, so there is a little space below them. */
const floatingHeight = -ground * robotSize + 0.12;
const nameHeight = 1.85;
const machineNameHeight = 2.75;
/** Above the names of those who stand there. */
const stageNameHeight = 2.7;
/** Names further away would only cover each other. */
const furthestName = 26;

const cameraDistance = 6.2;
const lookingHeight = 1.45;
const lowestPitch = 0.08;
const highestPitch = 0.95;
/** So that a very long pause does not make the arrows jump far. */
const longestStep = 0.1;
/** What is on the lower half of a narrow screen while a game is chosen. */
const shiftBehindGame = 0.45;
const narrowAspectRatio = 0.8;
const shiftsPerSecond = 6;
/** Sharper pictures only cost time. */
const maxPixelRatio = 2;

export type Direction = "FORWARD" | "BACK" | "LEFT" | "RIGHT";

/** Where a name belongs on the screen, in pixels. Nothing if nobody can see it. */
export type LabelPlace = { x: number; y: number; distance: number } | undefined;

export const ownLabel = "you";
export const stageLabel = "stage";
export const createGameLabel = (slug: string) => `game ${slug}`;
export const createPlayerLabel = (userId: string) => `player ${userId}`;

interface WorldListener {
  /** The player walks to somewhere else, so the hub should know. */
  handleWalk: () => void;
  /** The player stands in front of another game, or of none. */
  handleGameChange: (slug: string | undefined) => void;
  placeLabel: (label: string, place: LabelPlace) => void;
}

/** Everything that can be seen in the arcade, and how it moves. */
export class ArcadeWorld {
  private readonly own: Walker;
  private readonly visitors = new Map<string, Walker>();
  private stagePlaces = new Map<string, number>();
  private looks: Record<string, Look> = {};
  private ownPicture: Look["picture"];
  private walkingSpeed = 4;

  private games: GamePlace[] = [];
  private hallLength = calculateHallLength(0);
  private walls: StoredModel;
  private readonly machines: StoredModel[];
  private readonly images = new Map<string, WebGLTexture>();
  private readonly robots = new Map<string, StoredModel>();

  private readonly pressedDirections = new Set<Direction>();
  private cameraYaw = 0;
  private cameraPitch = 0.3;
  private camera: Matrix = new Float32Array(16);
  private eye: Vector = [0, 0, 0];
  /** Moves the player above the game that they chose. */
  private pictureShift = 0;

  /** The game that the player chose, also while they still walk there. */
  private chosenGame: GamePlace | undefined;
  private reportedSlug: string | undefined;
  private frame = 0;
  private lastTime: number | undefined;
  private isStopped = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly renderer: ArcadeRenderer,
    private readonly wantsLessMotion: boolean,
    private readonly listener: WorldListener,
  ) {
    // Not exactly the same place for everyone, or all would be in one robot.
    this.own = new Walker({
      x: Math.random() * 4 - 2,
      z: Math.random() * 2 - 0.5,
    });
    this.walls = renderer.storeModel(buildWalls(this.hallLength));
    this.machines = accentColors.map((color) =>
      renderer.storeModel(buildMachine(color)),
    );
  }

  start() {
    this.frame = requestAnimationFrame(this.showNextPicture);
  }

  stop() {
    this.isStopped = true;
    cancelAnimationFrame(this.frame);
  }

  setGames(games: readonly CatalogGame[]) {
    this.games = placeGames(games.map(({ slug }) => slug));
    this.hallLength = calculateHallLength(games.length);
    this.walls = this.renderer.storeModel(buildWalls(this.hallLength));
    for (const game of games) void this.loadImage(game);
  }

  setArcade({ visitors, elsewhere, walkingSpeed }: ArcadeDetails) {
    this.walkingSpeed = walkingSpeed;
    const userIds = new Set(visitors.map(({ userId }) => userId));
    for (const userId of this.visitors.keys()) {
      if (!userIds.has(userId)) this.visitors.delete(userId);
    }
    for (const { userId, x, z, targetX, targetZ } of visitors) {
      const place = keepInHall({ x, z }, this.hallLength);
      let walker = this.visitors.get(userId);
      if (!walker) {
        walker = new Walker(place);
        this.visitors.set(userId, walker);
      }
      const target = { x: targetX, z: targetZ };
      walker.follow(place, keepInHall(target, this.hallLength));
    }
    this.stagePlaces = assignStagePlaces(
      this.stagePlaces,
      elsewhere.map(({ userId }) => userId),
    );
  }

  setLooks(looks: Record<string, Look>, ownPicture: Look["picture"]) {
    this.looks = looks;
    this.ownPicture = ownPicture;
  }

  /** Where the player is right now and where they walk to. */
  describeWalk(): ArcadeWalk {
    const { place, target } = this.own;
    return { x: place.x, z: place.z, targetX: target.x, targetZ: target.z };
  }

  pressDirection(direction: Direction) {
    this.pressedDirections.add(direction);
  }

  releaseDirection(direction: Direction) {
    if (!this.pressedDirections.delete(direction)) return;
    if (this.pressedDirections.size === 0) this.walkTo(this.own.place);
  }

  /** For example because the window has lost the focus. */
  releaseAllDirections() {
    for (const direction of [...this.pressedDirections]) {
      this.releaseDirection(direction);
    }
  }

  turnCamera(yaw: number, pitch: number) {
    this.cameraYaw += yaw;
    this.cameraPitch = Math.max(
      lowestPitch,
      Math.min(highestPitch, this.cameraPitch + pitch),
    );
  }

  walkToGame(slug: string) {
    const game = this.games.find((place) => place.slug === slug);
    if (!game) return;
    this.walkTo(keepInHall(game.front, this.hallLength));
    this.chosenGame = game;
  }

  /** To a game or a place on the floor, in pixels from the corner of the canvas. */
  walkToPixel(pixelX: number, pixelY: number) {
    const direction = this.findDirection(pixelX, pixelY);
    const game = this.findGameBehind(direction);
    if (game) {
      this.walkToGame(game.slug);
      return;
    }
    const [eyeX, eyeY, eyeZ] = this.eye;
    // Above the horizon is no floor.
    if (direction[1] > -0.01) return;
    const distance = -eyeY / direction[1];
    this.walkTo(
      keepInHall(
        {
          x: eyeX + direction[0] * distance,
          z: eyeZ + direction[2] * distance,
        },
        this.hallLength,
      ),
    );
  }

  private walkTo(target: FloorPlace) {
    this.chosenGame = undefined;
    this.own.walkTo(target);
    this.listener.handleWalk();
  }

  /** From the camera through a pixel into the world. */
  private findDirection(pixelX: number, pixelY: number): Vector {
    const { clientWidth, clientHeight } = this.canvas;
    const halfHeight = Math.tan(this.findFieldOfView() / 2);
    const right =
      ((pixelX / clientWidth) * 2 - 1) *
      halfHeight *
      (clientWidth / clientHeight);
    const up =
      (1 - (pixelY / clientHeight) * 2 - this.pictureShift) * halfHeight;
    const cosineYaw = Math.cos(this.cameraYaw);
    const sineYaw = Math.sin(this.cameraYaw);
    const cosinePitch = Math.cos(this.cameraPitch);
    const sinePitch = Math.sin(this.cameraPitch);
    const forward = cosinePitch + up * sinePitch;
    return [
      right * cosineYaw - forward * sineYaw,
      up * cosinePitch - sinePitch,
      -right * sineYaw - forward * cosineYaw,
    ];
  }

  private findGameBehind(direction: Vector): GamePlace | undefined {
    const [eyeX, eyeY, eyeZ] = this.eye;
    const length = Math.hypot(...direction);
    let nearest: { game: GamePlace; distance: number } | undefined;
    for (const game of this.games) {
      const toMachine: Vector = [
        game.machine.x - eyeX,
        1.35 - eyeY,
        game.machine.z - eyeZ,
      ];
      const distance =
        (toMachine[0] * direction[0] +
          toMachine[1] * direction[1] +
          toMachine[2] * direction[2]) /
        length;
      const missedBy = Math.sqrt(
        Math.max(0, Math.hypot(...toMachine) ** 2 - distance ** 2),
      );
      if (distance > 0 && missedBy < 1.15) {
        if (!nearest || distance < nearest.distance) {
          nearest = { game, distance };
        }
      }
    }
    return nearest?.game;
  }

  /** Narrow screens see as much to the sides as a square one. */
  private findFieldOfView(): number {
    const aspectRatio = this.canvas.clientWidth / this.canvas.clientHeight;
    const halfHeight = Math.tan(0.45) / Math.min(1, aspectRatio * 1.15);
    return 2 * Math.atan(halfHeight);
  }

  // A field, so that it can be passed on as a function.
  private readonly showNextPicture = (time: number) => {
    if (this.isStopped) return;
    const seconds = (time - (this.lastTime ?? time)) / 1000;
    this.lastTime = time;
    this.steer();
    this.move(seconds);
    this.reportGame();
    if (this.canvas.clientWidth > 0 && this.canvas.clientHeight > 0) {
      this.placeCamera();
      this.paint(time / 1000);
      this.placeLabels();
    }
    this.frame = requestAnimationFrame(this.showNextPicture);
  };

  /** Walks where the pressed keys lead, seen from the camera. */
  private steer() {
    if (this.pressedDirections.size === 0) return;
    const read = (direction: Direction) =>
      this.pressedDirections.has(direction) ? 1 : 0;
    const right = read("RIGHT") - read("LEFT");
    const forward = read("FORWARD") - read("BACK");
    const cosine = Math.cos(this.cameraYaw);
    const sine = Math.sin(this.cameraYaw);
    const target = findFurthestPlace(
      this.own.place,
      {
        x: right * cosine - forward * sine,
        z: -right * sine - forward * cosine,
      },
      this.hallLength,
    );
    // Only if the direction has changed, not with every step.
    if (measureDistance(target, this.own.target) > 0.05) this.walkTo(target);
  }

  private move(seconds: number) {
    // With keys, somebody else decides when to stop, so a pause does not count.
    const ownSeconds =
      this.pressedDirections.size > 0
        ? Math.min(seconds, longestStep)
        : seconds;
    this.own.move(ownSeconds, this.walkingSpeed);
    for (const walker of this.visitors.values()) {
      walker.move(seconds, this.walkingSpeed);
    }
    const wantedShift =
      this.reportedSlug !== undefined &&
      this.canvas.clientWidth < this.canvas.clientHeight * narrowAspectRatio
        ? shiftBehindGame
        : 0;
    this.pictureShift +=
      (wantedShift - this.pictureShift) *
      (this.wantsLessMotion ? 1 : Math.min(1, seconds * shiftsPerSecond));
    if (this.chosenGame && !this.own.isWalking) {
      this.own.lookTowards(this.chosenGame.machine);
    }
  }

  private reportGame() {
    const game = this.chosenGame ?? findGameInReach(this.games, this.own.place);
    if (game?.slug === this.reportedSlug) return;
    this.reportedSlug = game?.slug;
    this.listener.handleGameChange(game?.slug);
  }

  private placeCamera() {
    const { clientWidth, clientHeight } = this.canvas;
    const { x, z } = this.own.place;
    const behind = Math.cos(this.cameraPitch) * cameraDistance;
    const target: Vector = [x, lookingHeight, z];
    this.eye = [
      x + Math.sin(this.cameraYaw) * behind,
      lookingHeight + Math.sin(this.cameraPitch) * cameraDistance,
      z + Math.cos(this.cameraYaw) * behind,
    ];
    this.camera = multiply(
      createPerspective(
        this.findFieldOfView(),
        clientWidth / clientHeight,
        0.2,
        120,
        this.pictureShift,
      ),
      createView(this.eye, target),
    );
  }

  private paint(seconds: number) {
    const { canvas, renderer } = this;
    const pixelRatio = Math.min(window.devicePixelRatio, maxPixelRatio);
    const width = Math.round(canvas.clientWidth * pixelRatio);
    const height = Math.round(canvas.clientHeight * pixelRatio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const animationTime = this.wantsLessMotion ? 0 : seconds;
    renderer.startPicture(this.camera, this.cameraYaw, animationTime);
    renderer.paintModel(this.walls, createPlacement([0, 0, 0]), true);
    renderer.paintFloor(
      this.hallLength,
      this.own.isWalking && this.pressedDirections.size === 0
        ? this.own.target
        : undefined,
    );

    this.games.forEach(({ slug, machine, heading }, index) => {
      const placement = createPlacement([machine.x, 0, machine.z], { heading });
      const model = this.machines[index % this.machines.length];
      if (model) renderer.paintModel(model, placement);
      const image = this.images.get(slug);
      const isNear = slug === this.reportedSlug;
      if (image) renderer.paintScreen(image, placement, isNear ? 1.15 : 0.92);
    });

    const glows: Glow[] = [];
    const paintWalker = (
      walker: Walker,
      picture: Look["picture"],
      offset: number,
      color: Glow["color"],
    ) => {
      glows.push({ place: walker.place, size: 0.75, color });
      const float =
        Math.sin(animationTime * 2.4 + offset) *
        (this.wantsLessMotion ? 0 : 0.035);
      renderer.paintModel(
        this.findRobot(picture),
        createPlacement(
          [walker.place.x, floatingHeight + float, walker.place.z],
          {
            heading: walker.heading,
            lean: walker.isWalking ? 0.16 : 0,
            size: robotSize,
          },
        ),
      );
    };
    paintWalker(this.own, this.ownPicture, 0, [1, 0.88, 0.25, 0.75]);
    let offset = 1;
    for (const [userId, walker] of this.visitors) {
      const picture = this.looks[userId]?.picture;
      paintWalker(walker, picture, offset++, [0.72, 0.45, 1, 0.8]);
    }
    renderer.paintGlows(glows);

    for (const [userId, index] of this.stagePlaces) {
      const { x, z, height } = placeOnStage(index);
      renderer.paintGhost(
        this.findRobot(this.looks[userId]?.picture),
        createPlacement([x, floatingHeight + height, z], { size: robotSize }),
      );
    }
  }

  private findRobot(picture: Look["picture"]): StoredModel {
    const key = picture ?? "";
    let robot = this.robots.get(key);
    if (!robot) {
      robot = this.renderer.storeModel(buildRobot(picture, robotFineness));
      this.robots.set(key, robot);
    }
    return robot;
  }

  private placeLabels() {
    const { placeLabel } = this.listener;
    const placeAt = (label: string, place: Vector) =>
      placeLabel(label, this.findPixel(place));
    const placeName = (label: string, { x, z }: FloorPlace, height = 0) =>
      placeAt(label, [x, nameHeight + height, z]);

    placeName(ownLabel, this.own.place);
    for (const [userId, walker] of this.visitors) {
      placeName(createPlayerLabel(userId), walker.place);
    }
    let highestPlace = 0;
    for (const [userId, index] of this.stagePlaces) {
      const place = placeOnStage(index);
      highestPlace = Math.max(highestPlace, place.height);
      placeName(createPlayerLabel(userId), place, place.height);
    }
    for (const { slug, machine } of this.games) {
      placeAt(createGameLabel(slug), [machine.x, machineNameHeight, machine.z]);
    }
    placeAt(stageLabel, [stage.x, stageNameHeight + highestPlace, stage.z]);
  }

  private findPixel(place: Vector): LabelPlace {
    const point = project(this.camera, place);
    if (!point || point.distance > furthestName) return undefined;
    if (Math.abs(point.x) > 1.2 || Math.abs(point.y) > 1.2) return undefined;
    return {
      x: ((point.x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - point.y) / 2) * this.canvas.clientHeight,
      distance: point.distance,
    };
  }

  private async loadImage(game: CatalogGame) {
    this.setImage(game.slug, (context, width, height) =>
      drawFirstLetter(context, width, height, game),
    );
    if (!game.hasImage) return;
    const image = new Image();
    image.src = createImageUrl(game.slug);
    try {
      await image.decode();
    } catch {
      // The first letter is good enough.
      return;
    }
    if (this.isStopped) return;
    this.setImage(game.slug, (context, width, height) => {
      // Fills the whole screen, whatever shape the image has.
      const scale = Math.max(
        width / image.naturalWidth,
        height / image.naturalHeight,
      );
      const imageWidth = image.naturalWidth * scale;
      const imageHeight = image.naturalHeight * scale;
      context.drawImage(
        image,
        (width - imageWidth) / 2,
        (height - imageHeight) / 2,
        imageWidth,
        imageHeight,
      );
    });
  }

  private setImage(
    slug: string,
    drawImage: Parameters<ArcadeRenderer["storeImage"]>[0],
  ) {
    const previousImage = this.images.get(slug);
    if (previousImage) this.renderer.removeImage(previousImage);
    this.images.set(slug, this.renderer.storeImage(drawImage));
  }
}

const placeholderColors = [
  ["#7234f5", "#2b0d5d"],
  ["#ff2e67", "#440f4c"],
  ["#23b8f0", "#1a0d39"],
] as const;

/** For a game without an image, like `GameImage` does it. */
function drawFirstLetter(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  { slug, name }: CatalogGame,
) {
  const sum = [...slug].reduce(
    (letters, letter) => letters + letter.charCodeAt(0),
    0,
  );
  const [from, to] =
    placeholderColors[sum % placeholderColors.length] ?? placeholderColors[0];
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#faf8ff";
  context.font = `italic 900 ${height * 0.6}px "Barlow Condensed", sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText([...name][0]?.toUpperCase() ?? "", width / 2, height * 0.54);
}
