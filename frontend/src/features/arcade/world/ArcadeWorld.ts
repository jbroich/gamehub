import type {
  ArcadeDetails,
  ArcadeWalk,
  Look,
  PublicLobby,
} from "../../../api/hub";
import { buildRobot, ground } from "../../catalog/robot/model";
import {
  qualities,
  type ArcadeRenderer,
  type Beam,
  type CameraView,
  type Glow,
  type PlacedModel,
  type StoredModel,
} from "./ArcadeRenderer";
import { Covers } from "./Covers";
import {
  assignPlaces,
  desk,
  findOnMonitor,
  findSpotInReach,
  floor,
  getSpotFront,
  keepInHall,
  measureDistance,
  monitor as monitorPlace,
  placeOnStage,
  portals,
  stage,
  stagePlaceCount,
  type FloorPlace,
  type Spot,
} from "./hall";
import {
  createPerspective,
  createPlacement,
  createView,
  mix,
  multiply,
  project,
  shorten,
  type Vector,
} from "./matrix";
import {
  buildDesk,
  buildGround,
  buildHalo,
  buildMonitorFrame,
  buildPedestal,
  buildPillar,
  buildPortal,
  buildRoof,
  pillarDistance,
  portalMiddle,
} from "./meshes";
import { Monitor } from "./Monitor";
import { findGameOnPicture, type MonitorGame } from "./MonitorPicture";
import { findFurthestPlace, Walker } from "./Walker";

/** Enough for robots that are only a part of the picture. */
const robotFineness = 0.5;
const robotSize = 0.62;
/** Robots float, so there is a little space below them. */
const floatingHeight = -ground * robotSize + 0.12;
const nameHeight = 1.85;
const portalNameHeight = 5.2;
/** Names further away would only cover each other. */
const furthestName = 34;

const statueSize = 2.5;
const statuePlaces = [
  { x: -15.5, z: -28 },
  { x: 15.5, z: -28 },
];
/** Around the floor, but neither in front of the monitor nor at the entrance. */
const pillarAngles = [-2.3, -1.72, -1.14, 1.14, 1.72, 2.3];

const cameraDistance = 6.6;
const lookingHeight = 1.95;
const lowestPitch = 0.02;
const highestPitch = 0.9;
const blendsPerSecond = 2.2;
/** So that a very long pause does not make anything jump far. */
const longestStep = 0.1;

/** What is on the lower half of a narrow screen while something is chosen. */
const narrowAspectRatio = 0.8;
const shiftOnNarrowScreens = 0.45;
/** What is on the right of a wide one while the games are open, in pixels. */
const panelWidth = 440;

/** Below 38 pictures per second, everything gets simpler. */
const slowestPicture = 0.026;
const picturesPerCheck = 45;

export type Direction = "FORWARD" | "BACK" | "LEFT" | "RIGHT";

/** What is in front of the player: the monitor, or the portal of a lobby. */
export type ArcadeSpot =
  { kind: "MONITOR" } | { kind: "PORTAL"; lobbyId: string };

/** Where a name belongs on the screen, in pixels. Nothing if nobody can see it. */
export type LabelPlace = { x: number; y: number; distance: number } | undefined;

export const ownLabel = "you";
export const stageLabel = "stage";
export const createPortalLabel = (lobbyId: string) => `portal ${lobbyId}`;
export const createPlayerLabel = (userId: string) => `player ${userId}`;

interface WorldListener {
  /** The player walks to somewhere else, so the hub should know. */
  handleWalk: () => void;
  /** The player stands in front of something else, or of nothing. */
  handleSpotChange: (spot: ArcadeSpot | undefined) => void;
  /** The player pointed at a game on the monitor. */
  handleGameChoice: (slug: string) => void;
  placeLabel: (label: string, place: LabelPlace) => void;
}

interface OpenPortal {
  lobby: PublicLobby;
  image: WebGLTexture;
}

/** Everything that can be seen in the arcade, and how it moves. */
export class ArcadeWorld {
  private readonly own: Walker;
  private readonly visitors = new Map<string, Walker>();
  private stagePlaces = new Map<string, number>();
  private looks: Record<string, Look> = {};
  private ownPicture: Look["picture"];
  private walkingSpeed = 4;

  private readonly covers: Covers;
  private readonly monitor: Monitor;
  /** By the ID of the lobby */
  private portalPlaces = new Map<string, number>();
  private readonly openPortals = new Map<number, OpenPortal>();
  private readonly robots = new Map<string, StoredModel>();
  /** Everything that never moves. */
  private readonly hall: PlacedModel[];
  private readonly halos: StoredModel[];
  private readonly statue: StoredModel;

  private readonly pressedDirections = new Set<Direction>();
  private cameraYaw = 0;
  private cameraPitch = 0.1;
  private view: CameraView | undefined;
  /** From 0, behind the player, to 1, in front of the monitor */
  private monitorShare = 0;
  /** Moves the player above what they chose. */
  private portalShare = 0;

  /** What the player chose, also while they still walk there. */
  private chosenSpot: Spot | undefined;
  private spot: Spot | undefined;
  /** Because another lobby can get the portal in front of the player. */
  private spotLobbyId: string | undefined;
  private frame = 0;
  private lastTime: number | undefined;
  private isStopped = false;

  private qualityLevel: number = qualities.length - 1;
  private measuredPictures = 0;
  private measuredSeconds = 0;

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
    this.covers = new Covers((slug) => this.refreshCover(slug));
    this.monitor = new Monitor(renderer, this.covers, wantsLessMotion);
    this.halos = [
      renderer.storeModel(buildHalo(4.6, 0x4dffe0)),
      renderer.storeModel(buildHalo(3.3, 0xff2e8a)),
    ];
    this.statue = renderer.storeModel(buildRobot("PICTURE_GOLDEN", 0.6));
    this.hall = this.buildHall();
  }

  private buildHall(): PlacedModel[] {
    const { renderer } = this;
    const place = (model: StoredModel, position: Vector, heading = 0) => ({
      model,
      placement: createPlacement(position, { heading }),
    });
    const pillar = renderer.storeModel(buildPillar());
    const portal = renderer.storeModel(buildPortal());
    const pedestal = renderer.storeModel(buildPedestal());
    return [
      place(renderer.storeModel(buildGround()), [0, 0, 0]),
      place(renderer.storeModel(buildRoof()), [floor.x, 0, floor.z]),
      place(renderer.storeModel(buildMonitorFrame()), [0, 0, 0]),
      place(renderer.storeModel(buildDesk()), [desk.x, 0, desk.z]),
      ...pillarAngles.map((angle) =>
        place(
          pillar,
          [
            floor.x + Math.sin(angle) * pillarDistance,
            0,
            floor.z - Math.cos(angle) * pillarDistance,
          ],
          -angle,
        ),
      ),
      ...portals.map(({ place: { x, z }, heading }) =>
        place(portal, [x, 0, z], heading),
      ),
      ...statuePlaces.map(({ x, z }) => place(pedestal, [x, 0, z])),
    ];
  }

  start() {
    this.frame = requestAnimationFrame(this.showNextPicture);
  }

  stop() {
    this.isStopped = true;
    cancelAnimationFrame(this.frame);
  }

  /**
   * @param games in the order in which the player goes through them
   * @param chosenSlug nothing as long as they have not chosen one
   */
  setGames(games: readonly MonitorGame[], chosenSlug: string | undefined) {
    this.monitor.setGames(games, chosenSlug);
  }

  /** Every lobby gets a portal, as long as there are enough. */
  setLobbies(lobbies: readonly PublicLobby[]) {
    this.portalPlaces = assignPlaces(
      this.portalPlaces,
      lobbies.map(({ id }) => id),
      portals.length,
    );
    const previousPortals = new Map(this.openPortals);
    this.openPortals.clear();
    for (const lobby of lobbies) {
      const index = this.portalPlaces.get(lobby.id);
      if (index === undefined) continue;
      const previous = previousPortals.get(index);
      const isSameGame = previous?.lobby.game.slug === lobby.game.slug;
      if (previous && isSameGame) previousPortals.delete(index);
      this.openPortals.set(index, {
        lobby,
        image:
          previous && isSameGame
            ? previous.image
            : this.renderer.storeImage(this.drawPortalImage(lobby)),
      });
    }
    for (const { image } of previousPortals.values()) {
      this.renderer.removeImage(image);
    }
    if (typeof this.chosenSpot === "number") {
      if (!this.openPortals.has(this.chosenSpot)) this.chosenSpot = undefined;
    }
  }

  private drawPortalImage({ game }: PublicLobby): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 384;
    const context = canvas.getContext("2d");
    if (context) this.covers.draw(context, game, [0, 0, 384, 384]);
    return canvas;
  }

  private refreshCover(slug: string) {
    if (this.isStopped) return;
    this.monitor.refresh();
    for (const { lobby, image } of this.openPortals.values()) {
      if (lobby.game.slug !== slug) continue;
      this.renderer.replaceImage(image, this.drawPortalImage(lobby));
    }
  }

  setArcade({ visitors, elsewhere, walkingSpeed }: ArcadeDetails) {
    this.walkingSpeed = walkingSpeed;
    const userIds = new Set(visitors.map(({ userId }) => userId));
    for (const userId of this.visitors.keys()) {
      if (!userIds.has(userId)) this.visitors.delete(userId);
    }
    for (const { userId, x, z, targetX, targetZ } of visitors) {
      const place = keepInHall({ x, z });
      let walker = this.visitors.get(userId);
      if (!walker) {
        walker = new Walker(place);
        this.visitors.set(userId, walker);
      }
      walker.follow(place, keepInHall({ x: targetX, z: targetZ }));
    }
    this.stagePlaces = assignPlaces(
      this.stagePlaces,
      elsewhere.map(({ userId }) => userId),
      stagePlaceCount,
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

  walkToMonitor() {
    this.walkToSpot("MONITOR");
  }

  private walkToSpot(spot: Spot) {
    const front = getSpotFront(spot);
    if (!front) return;
    this.walkTo(keepInHall(front));
    this.chosenSpot = spot;
  }

  /** Back to where the player sees the whole hall. */
  leaveSpot() {
    const { x, z } = this.own.place;
    this.walkTo(
      keepInHall(this.spot === "MONITOR" ? { x, z: z + 6 } : { x: x * 0.4, z }),
    );
  }

  /** To whatever is there, in pixels from the corner of the canvas. */
  pointAt(pixelX: number, pixelY: number) {
    const { view } = this;
    if (!view) return;
    const direction = this.findDirection(view, pixelX, pixelY);
    const onMonitor = findOnMonitor(view.eye, direction);
    if (onMonitor) {
      const index = findGameOnPicture(
        this.monitor.gameCount,
        this.monitor.shownIndex,
        onMonitor,
      );
      // Without one in the strip, it is the large one.
      const game = this.monitor.getGame(index ?? this.monitor.shownIndex);
      if (this.chosenSpot !== "MONITOR") this.walkToMonitor();
      if (game) this.listener.handleGameChoice(game.slug);
      return;
    }
    const portal = this.findPortalBehind(view.eye, direction);
    if (portal !== undefined) {
      this.walkToSpot(portal);
      return;
    }
    // Above the horizon is no floor.
    if (direction[1] > -0.01) return;
    const distance = -view.eye[1] / direction[1];
    this.walkTo(
      keepInHall({
        x: view.eye[0] + direction[0] * distance,
        z: view.eye[2] + direction[2] * distance,
      }),
    );
  }

  private walkTo(target: FloorPlace) {
    this.chosenSpot = undefined;
    this.own.walkTo(target);
    this.listener.handleWalk();
  }

  /** From the camera through a pixel into the world. */
  private findDirection(
    { forward, right, up, shift }: CameraView,
    pixelX: number,
    pixelY: number,
  ): Vector {
    const x = (pixelX / this.canvas.clientWidth) * 2 - 1 - shift[0];
    const y = 1 - (pixelY / this.canvas.clientHeight) * 2 - shift[1];
    return [
      forward[0] + right[0] * x + up[0] * y,
      forward[1] + right[1] * x + up[1] * y,
      forward[2] + right[2] * x + up[2] * y,
    ];
  }

  private findPortalBehind(
    [eyeX, eyeY, eyeZ]: Vector,
    direction: Vector,
  ): number | undefined {
    const [x, y, z] = shorten(direction);
    let nearest: { index: number; distance: number } | undefined;
    for (const index of this.openPortals.keys()) {
      const portal = portals[index];
      if (!portal) continue;
      const way: Vector = [
        portal.place.x - eyeX,
        portalMiddle - eyeY,
        portal.place.z - eyeZ,
      ];
      const distance = way[0] * x + way[1] * y + way[2] * z;
      const missedBy = Math.sqrt(
        Math.max(0, Math.hypot(...way) ** 2 - distance ** 2),
      );
      if (distance < 0 || missedBy > 2.3) continue;
      if (!nearest || distance < nearest.distance) {
        nearest = { index, distance };
      }
    }
    return nearest?.index;
  }

  // A field, so that it can be passed on as a function.
  private readonly showNextPicture = (time: number) => {
    if (this.isStopped) return;
    const seconds = Math.max(0, (time - (this.lastTime ?? time)) / 1000);
    this.lastTime = time;
    this.checkSpeed(seconds);
    this.steer();
    this.move(seconds);
    this.reportSpot();
    if (this.canvas.clientWidth > 0 && this.canvas.clientHeight > 0) {
      this.view = this.placeCamera();
      this.paint(this.view, time / 1000);
      this.placeLabels(this.view);
    }
    this.frame = requestAnimationFrame(this.showNextPicture);
  };

  /** Not every phone can do everything. */
  private checkSpeed(seconds: number) {
    // The page was in the background, or has only just started.
    if (seconds > 0.4) return;
    this.measuredPictures++;
    this.measuredSeconds += seconds;
    if (this.measuredPictures < picturesPerCheck) return;
    const isTooSlow =
      this.measuredSeconds / this.measuredPictures > slowestPicture;
    if (isTooSlow && this.qualityLevel > 0) this.qualityLevel--;
    this.measuredPictures = 0;
    this.measuredSeconds = 0;
  }

  /** Walks where the pressed keys lead, seen from the camera. */
  private steer() {
    if (this.pressedDirections.size === 0) return;
    const read = (direction: Direction) =>
      this.pressedDirections.has(direction) ? 1 : 0;
    const right = read("RIGHT") - read("LEFT");
    const forward = read("FORWARD") - read("BACK");
    const cosine = Math.cos(this.cameraYaw);
    const sine = Math.sin(this.cameraYaw);
    const target = findFurthestPlace(this.own.place, {
      x: right * cosine - forward * sine,
      z: -right * sine - forward * cosine,
    });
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
    this.monitor.move(seconds);
    if (!this.own.isWalking && this.spot !== undefined) {
      this.own.lookTowards(
        this.spot === "MONITOR" ? desk : (portals[this.spot]?.place ?? desk),
      );
    }

    const blend = (share: number, isWanted: boolean) => {
      const step = this.wantsLessMotion ? 1 : seconds * blendsPerSecond;
      return isWanted ? Math.min(1, share + step) : Math.max(0, share - step);
    };
    this.monitorShare = blend(
      this.monitorShare,
      this.spot === "MONITOR" && !this.isWalkingFar(),
    );
    this.portalShare = blend(
      this.portalShare,
      typeof this.spot === "number" && this.isNarrow(),
    );
  }

  /** The camera only leaves the player once they are almost there. */
  private isWalkingFar() {
    return measureDistance(this.own.place, this.own.target) > 3;
  }

  private isNarrow() {
    const { clientWidth, clientHeight } = this.canvas;
    return clientWidth < clientHeight * narrowAspectRatio;
  }

  private reportSpot() {
    const spot =
      this.chosenSpot ??
      findSpotInReach(this.own.place, this.openPortals.keys());
    const lobbyId =
      typeof spot === "number"
        ? this.openPortals.get(spot)?.lobby.id
        : undefined;
    if (spot === this.spot && lobbyId === this.spotLobbyId) return;
    this.spot = spot;
    this.spotLobbyId = lobbyId;
    this.listener.handleSpotChange(
      spot === "MONITOR"
        ? { kind: "MONITOR" }
        : lobbyId === undefined
          ? undefined
          : { kind: "PORTAL", lobbyId },
    );
  }

  private placeCamera(): CameraView {
    const { clientWidth, clientHeight } = this.canvas;
    const aspectRatio = clientWidth / clientHeight;
    // Narrow screens see as much to the sides as a square one.
    const halfHeight = Math.tan(0.46) / Math.min(1, aspectRatio * 1.15);
    const halfWidth = halfHeight * aspectRatio;

    const { x, z } = this.own.place;
    const behind = Math.cos(this.cameraPitch) * cameraDistance;
    const playerTarget: Vector = [x, lookingHeight, z];
    const playerEye: Vector = [
      x + Math.sin(this.cameraYaw) * behind,
      lookingHeight + Math.sin(this.cameraPitch) * cameraDistance,
      z + Math.cos(this.cameraYaw) * behind,
    ];

    const isNarrow = this.isNarrow();
    const ease = (share: number) => share * share * (3 - 2 * share);
    const share = ease(this.monitorShare);
    // How much of the picture is left next to the list of games
    const freeWidth = isNarrow
      ? 1
      : Math.max(0.4, 1 - panelWidth / clientWidth);
    const freeHeight = isNarrow ? 0.42 : 0.86;
    const middle = monitorPlace.bottom + monitorPlace.height / 2;
    const monitorDistance = Math.max(
      (monitorPlace.width * 0.53) / (halfWidth * freeWidth),
      (monitorPlace.height * 0.58) / (halfHeight * freeHeight),
    );
    const eye = mix(
      playerEye,
      [0, middle - 0.6, monitorPlace.z + 1.5 + monitorDistance],
      share,
    );
    const target = mix(playerTarget, [0, middle, monitorPlace.z], share);
    const shift: readonly [number, number] = [
      -(1 - freeWidth) * share,
      (isNarrow ? 0.4 : 0) * share +
        shiftOnNarrowScreens * ease(this.portalShare),
    ];

    const forward = shorten([
      target[0] - eye[0],
      target[1] - eye[1],
      target[2] - eye[2],
    ]);
    const side = shorten([-forward[2], 0, forward[0]]);
    const up: Vector = [
      side[1] * forward[2] - side[2] * forward[1],
      side[2] * forward[0] - side[0] * forward[2],
      side[0] * forward[1] - side[1] * forward[0],
    ];
    const stretch = ([a, b, c]: Vector, length: number): Vector => [
      a * length,
      b * length,
      c * length,
    ];
    return {
      matrix: multiply(
        createPerspective(
          2 * Math.atan(halfHeight),
          aspectRatio,
          0.3,
          150,
          shift,
        ),
        createView(eye, target),
      ),
      eye,
      yaw: Math.atan2(-forward[0], -forward[2]),
      forward,
      right: stretch(side, halfWidth),
      up: stretch(up, halfHeight),
      shift,
    };
  }

  private paint(view: CameraView, seconds: number) {
    const { canvas, renderer } = this;
    const quality = qualities[this.qualityLevel] ?? qualities[0];
    const pixelRatio = Math.min(window.devicePixelRatio, quality.pixelRatio);
    const width = Math.round(canvas.clientWidth * pixelRatio);
    const height = Math.round(canvas.clientHeight * pixelRatio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    renderer.resize(width, height, quality);

    const animationTime = this.wantsLessMotion ? 0 : seconds;
    const models = [...this.hall, ...this.placeDecoration(animationTime)];
    const glows: Glow[] = [];
    this.placeRobots(models, glows, animationTime);
    glows.push(
      ...portals.map(({ front, place }, index): Glow => {
        const isOpen = this.openPortals.has(index);
        return {
          place: {
            x: place.x + (front.x - place.x) * 0.7,
            z: place.z + (front.z - place.z) * 0.7,
          },
          height: 0.03,
          size: 4.2,
          color: isOpen ? [0.2, 1, 1] : [0.4, 0.2, 1],
          strength: isOpen ? 0.55 : 0.28,
        };
      }),
    );

    renderer.paint({
      view,
      seconds: animationTime,
      models,
      ghosts: [...this.stagePlaces].map(([userId, index]) => {
        const { x, z, height: standingHeight } = placeOnStage(index);
        const float = Math.sin(animationTime * 1.6 + index * 1.3) * 0.04;
        return {
          model: this.findRobot(this.looks[userId]?.picture),
          placement: createPlacement(
            [x, floatingHeight + standingHeight + float, z],
            { size: robotSize },
          ),
        };
      }),
      glows,
      beams: placeBeams(
        animationTime,
        (this.stagePlaces.size > 0 ? 1 : 0.45) * (1 - this.monitorShare),
      ),
      portals: portals.map(({ place, heading }, index) => ({
        placement: createPlacement([place.x, 0, place.z], { heading }),
        image: this.openPortals.get(index)?.image,
        isNear: index === this.spot,
      })),
      monitor: this.monitor.describe(),
      marker:
        this.own.isWalking && this.pressedDirections.size === 0
          ? this.own.target
          : undefined,
    });
  }

  private placeDecoration(animationTime: number): PlacedModel[] {
    const halos = this.halos.map((model, index) => ({
      model,
      placement: createPlacement(
        [
          stage.x,
          // In front of the monitor, they would cover the games.
          8.8 +
            index * 1.6 +
            this.monitorShare * 12 +
            Math.sin(animationTime * 0.7 + index) * 0.15,
          stage.z,
        ],
        {
          heading: animationTime * (index === 0 ? 0.25 : -0.4),
          lean: index === 0 ? 0.06 : -0.12,
        },
      ),
    }));
    // The large robots look after the player.
    const statues = statuePlaces.map(({ x, z }, index) => ({
      model: this.statue,
      placement: createPlacement(
        [
          x,
          2.2 -
            ground * statueSize +
            Math.sin(animationTime * 0.9 + index * 2) * 0.12,
          z,
        ],
        {
          heading: Math.atan2(this.own.place.x - x, this.own.place.z - z),
          size: statueSize,
        },
      ),
    }));
    return [...halos, ...statues];
  }

  private placeRobots(
    models: PlacedModel[],
    glows: Glow[],
    animationTime: number,
  ) {
    const placeRobot = (
      walker: Walker,
      picture: Look["picture"],
      offset: number,
      color: Glow["color"],
    ) => {
      const { place } = walker;
      glows.push(
        { place, size: 1, color: [0, 0, 0], strength: -0.7 },
        { place, height: 0.03, size: 0.95, color, strength: 0.9 },
      );
      const float =
        Math.sin(animationTime * 2.4 + offset) *
        (this.wantsLessMotion ? 0 : 0.035);
      models.push({
        model: this.findRobot(picture),
        placement: createPlacement([place.x, floatingHeight + float, place.z], {
          heading: walker.heading,
          lean: walker.isWalking ? 0.16 : 0,
          size: robotSize,
        }),
      });
    };
    placeRobot(this.own, this.ownPicture, 0, [1.2, 0.9, 0.2]);
    let offset = 1;
    for (const [userId, walker] of this.visitors) {
      const picture = this.looks[userId]?.picture;
      placeRobot(walker, picture, offset++, [0.75, 0.4, 1.3]);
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

  private placeLabels(view: CameraView) {
    const { placeLabel } = this.listener;
    // In front of the monitor, nothing should cover the games.
    const isHidden = this.monitorShare > 0.3;
    const placeAt = (label: string, place: Vector) =>
      placeLabel(label, isHidden ? undefined : this.findPixel(view, place));
    const placeName = (label: string, { x, z }: FloorPlace, height = 0) =>
      placeAt(label, [x, nameHeight + height, z]);

    placeName(ownLabel, this.own.place);
    for (const [userId, walker] of this.visitors) {
      placeName(createPlayerLabel(userId), walker.place);
    }
    for (const [userId, index] of this.stagePlaces) {
      const place = placeOnStage(index);
      placeName(createPlayerLabel(userId), place, place.height);
    }
    for (const [index, { lobby }] of this.openPortals) {
      const place = portals[index]?.place;
      if (place) {
        placeAt(createPortalLabel(lobby.id), [
          place.x,
          portalNameHeight,
          place.z,
        ]);
      }
    }
    // Where nobody stands who comes in
    placeAt(stageLabel, [stage.x - 2.6, 0, stage.z + 3.9]);
  }

  private findPixel(view: CameraView, place: Vector): LabelPlace {
    const point = project(view.matrix, place);
    if (!point || point.distance > furthestName) return undefined;
    if (Math.abs(point.x) > 1.2 || Math.abs(point.y) > 1.2) return undefined;
    return {
      x: ((point.x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - point.y) / 2) * this.canvas.clientHeight,
      distance: point.distance,
    };
  }
}

/** Lamps in the roof that move slowly, and one that shows the holograms. */
function placeBeams(animationTime: number, stageLight: number): Beam[] {
  const colors = [
    [0.5, 0.12, 0.42],
    [0.14, 0.2, 0.62],
    [0.1, 0.42, 0.5],
  ] as const;
  const beams = Array.from({ length: 9 }, (_, index): Beam => {
    const angle = (index / 9) * 2 * Math.PI + 0.2;
    return {
      placement: createPlacement(
        [floor.x + Math.sin(angle) * 8, 18.3, floor.z + Math.cos(angle) * 8],
        {
          heading: angle + Math.sin(animationTime * 0.23 + index) * 0.5,
          lean: -0.35 - 0.3 * Math.sin(animationTime * 0.31 + index * 1.7),
        },
      ),
      length: 21,
      startRadius: 0.2,
      endRadius: 2.5,
      color: colors[index % colors.length] ?? colors[0],
    };
  });
  beams.push({
    placement: createPlacement([stage.x, 8.6, stage.z]),
    length: 8.6,
    startRadius: 3.1,
    endRadius: stage.radius - 0.2,
    color: [0.05 * stageLight, 0.34 * stageLight, 0.46 * stageLight],
  });
  return beams;
}
