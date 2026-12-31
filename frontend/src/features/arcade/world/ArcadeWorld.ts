import type {
  ArcadeDetails,
  ArcadeGesture,
  ArcadeWalk,
  Look,
  PublicLobby,
} from "../../../api/hub";
import {
  qualities,
  visibleRange,
  type ArcadeRenderer,
  type CameraView,
  type Glow,
  type PlacedModel,
  type StoredModel,
} from "./ArcadeRenderer";
import { placeRobot, storeRobot, type AnimatedRobot } from "./AnimatedRobot";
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
  buildBalloon,
  buildCloud,
  buildDesk,
  buildGround,
  buildIsland,
  buildLantern,
  buildMonitorFrame,
  buildPedestal,
  buildPlanter,
  buildPortal,
  buildStage,
  buildTree,
  portalMiddle,
} from "./meshes";
import { Monitor } from "./Monitor";
import { findGameOnPicture, type MonitorGame } from "./MonitorPicture";
import { Particles } from "./Particles";
import { RobotMotion } from "./RobotMotion";
import { findFurthestPlace, findNearestTurn, Walker } from "./Walker";

/** Enough for robots that are only a part of the picture. */
const robotFineness = 0.5;
/** The player always sees their own one from close by. */
const ownRobotFineness = 0.85;
const robotSize = 0.62;
const nameHeight = 2;
const portalNameHeight = 5.2;
/** Names further away would only cover each other. */
const furthestName = 34;

const statueSize = 2.5;
const statuePlaces = [
  { x: -15.5, z: -28 },
  { x: 15.5, z: -28 },
];
const statueHeight = 1.9;

/** Around the floor, where they hide neither the monitor nor a portal. */
const treeAngles = [-2.62, -2.02, -1.52, -1.06, 1.06, 1.52, 2.02, 2.62];
const treeDistance = 23.2;
const planterAngles = [-2.32, -1.78, -1.28, 1.28, 1.78, 2.32];
/** At the entrance and next to the desk, where nobody walks. */
const lanternPlaces = [
  { x: -11.8, z: 1.8 },
  { x: 11.8, z: 1.8 },
  { x: -8.6, z: -25.6 },
  { x: 8.6, z: -25.6 },
];
/** Far away, with their size. */
const islandPlaces = [
  { place: [-62, 3, -70], size: 1.7 },
  { place: [58, 9, -88], size: 2.1 },
  { place: [-88, 14, -20], size: 1.9 },
  { place: [80, -4, -28], size: 1.5 },
  { place: [-34, -6, -120], size: 2 },
] as const;
const balloonPlaces = [
  { place: [-31, 17, -58], size: 1.15 },
  { place: [36, 22, -66], size: 1.3 },
  { place: [64, 16, -52], size: 1.1 },
  { place: [-60, 25, -44], size: 1.2 },
] as const;
const cloudPlaces = [
  { place: [-34, -7, -46], size: 1.6 },
  { place: [38, -6, -44], size: 1.9 },
  { place: [-46, -9, -8], size: 1.8 },
  { place: [48, -8, -4], size: 1.6 },
  { place: [0, -9, -62], size: 2.4 },
  { place: [-80, 24, -96], size: 2 },
  { place: [74, 30, -110], size: 2.4 },
  { place: [20, 34, -130], size: 2.2 },
] as const;

const cameraDistance = 7.4;
const lookingHeight = 2.35;
/** The camera comes after the player, which makes the speed visible. */
const cameraFollowsPerSecond = 9;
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
  /** The player jumps or waves, and the others should see it. */
  handleGesture: (gesture: ArcadeGesture) => void;
  /** The player stands in front of something else, or of nothing. */
  handleSpotChange: (spot: ArcadeSpot | undefined) => void;
  /** The player pointed at a game on the monitor. */
  handleGameChoice: (slug: string) => void;
  placeLabel: (label: string, place: LabelPlace) => void;
}

/** Somebody in the hall, with everything that moves about them. */
interface Actor {
  walker: Walker;
  motion: RobotMotion;
  /** How many gestures the hub has counted, nothing before it told so. */
  gestureCount: number | undefined;
  secondsUntilDust: number;
}

const createActor = (place: FloorPlace, isCalm: boolean): Actor => ({
  walker: new Walker(place),
  motion: new RobotMotion(isCalm),
  gestureCount: undefined,
  secondsUntilDust: 0,
});

/** So close that somebody looks at them. */
const friendDistance = 4.5;
const secondsPerDust = 0.055;

interface OpenPortal {
  lobby: PublicLobby;
  image: WebGLTexture;
}

/** Everything that can be seen in the arcade, and how it moves. */
export class ArcadeWorld {
  private readonly own: Walker;
  private readonly ownActor: Actor;
  private readonly visitors = new Map<string, Actor>();
  /** Of those on the stage, and of the two large ones */
  private readonly ghostMotions = new Map<string, RobotMotion>();
  private readonly statueMotions: readonly RobotMotion[];
  private readonly particles = new Particles();
  private stagePlaces = new Map<string, number>();
  private looks: Record<string, Look> = {};
  private ownPicture: Look["picture"];
  private walkingSpeed = 4;

  private readonly covers: Covers;
  private readonly monitor: Monitor;
  /** By the ID of the lobby */
  private portalPlaces = new Map<string, number>();
  private readonly openPortals = new Map<number, OpenPortal>();
  private readonly robots = new Map<string, AnimatedRobot>();
  /** Everything that never moves. */
  private readonly hall: PlacedModel[];
  private readonly statue: AnimatedRobot;
  private readonly islands: StoredModel[];
  private readonly balloons: StoredModel[];
  private readonly clouds: StoredModel[];

  private readonly pressedDirections = new Set<Direction>();
  private cameraYaw = 0;
  private cameraPitch = 0.12;
  private view: CameraView | undefined;
  /** Where the camera thinks that the player is. */
  private followedPlace: { x: number; y: number; z: number };
  private speedShare = 0;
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
    this.ownActor = createActor(
      { x: Math.random() * 4 - 2, z: Math.random() * 2 - 0.5 },
      wantsLessMotion,
    );
    this.statueMotions = statuePlaces.map(
      () => new RobotMotion(wantsLessMotion),
    );
    this.own = this.ownActor.walker;
    this.followedPlace = { ...this.own.place, y: 0 };
    this.covers = new Covers((slug) => this.refreshCover(slug));
    this.monitor = new Monitor(renderer, this.covers, wantsLessMotion);
    this.statue = storeRobot(renderer, "PICTURE_GOLDEN", 0.6);
    this.islands = [0, 1].map((seed) => renderer.storeModel(buildIsland(seed)));
    this.balloons = [0, 1, 2].map((seed) =>
      renderer.storeModel(buildBalloon(seed)),
    );
    this.clouds = [0, 1, 2].map((seed) =>
      renderer.storeModel(buildCloud(seed)),
    );
    this.hall = this.buildHall();
  }

  private buildHall(): PlacedModel[] {
    const { renderer } = this;
    const place = (model: StoredModel, position: Vector, heading = 0) => ({
      model,
      placement: createPlacement(position, { heading }),
    });
    const placeAround = (model: StoredModel, angle: number, distance: number) =>
      place(
        model,
        [
          floor.x + Math.sin(angle) * distance,
          0,
          floor.z - Math.cos(angle) * distance,
        ],
        // Towards the middle
        -angle,
      );
    const store = (model: Parameters<typeof renderer.storeModel>[0]) =>
      renderer.storeModel(model);
    const pedestal = store(buildPedestal());
    const lantern = store(buildLantern());
    const trees = [0, 1, 2, 3].map((seed) => store(buildTree(seed)));
    const planters = [0, 1].map((seed) => store(buildPlanter(seed)));
    const pick = (models: StoredModel[], index: number) =>
      models.slice(index % models.length)[0] ?? pedestal;
    return [
      place(store(buildGround()), [0, 0, 0]),
      place(store(buildStage()), [0, 0, 0]),
      place(store(buildMonitorFrame()), [0, 0, 0]),
      place(store(buildDesk()), [desk.x, 0, desk.z]),
      ...portals.map(({ place: { x, z }, heading }, index) =>
        place(store(buildPortal(index)), [x, 0, z], heading),
      ),
      ...statuePlaces.map(({ x, z }) => place(pedestal, [x, 0, z])),
      ...treeAngles.map((angle, index) =>
        placeAround(pick(trees, index), angle, treeDistance),
      ),
      ...planterAngles.map((angle, index) =>
        placeAround(pick(planters, index), angle, treeDistance + 0.6),
      ),
      ...lanternPlaces.map(({ x, z }) => place(lantern, [x, 0, z])),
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
    for (const visitor of visitors) {
      const { userId, x, z, targetX, targetZ } = visitor;
      const place = keepInHall({ x, z });
      let actor = this.visitors.get(userId);
      if (!actor) {
        actor = createActor(place, this.wantsLessMotion);
        this.visitors.set(userId, actor);
      }
      actor.walker.follow(place, keepInHall({ x: targetX, z: targetZ }));
      this.repeatGesture(actor, visitor.gesture, visitor.gestureCount);
    }
    const ghostIds = new Set(elsewhere.map(({ userId }) => userId));
    for (const userId of this.ghostMotions.keys()) {
      if (!ghostIds.has(userId)) this.ghostMotions.delete(userId);
    }
    this.stagePlaces = assignPlaces(
      this.stagePlaces,
      elsewhere.map(({ userId }) => userId),
      stagePlaceCount,
    );
  }

  /** What they did before the player saw them is over. */
  private repeatGesture(
    actor: Actor,
    gesture: ArcadeGesture | undefined,
    gestureCount: number,
  ) {
    const { gestureCount: previousCount } = actor;
    actor.gestureCount = gestureCount;
    if (previousCount === undefined || previousCount === gestureCount) return;
    if (gesture) actor.motion.makeGesture(gesture);
    // The second jump came so quickly that both arrived together.
    if (gesture === "JUMP" && gestureCount - previousCount === 2) {
      actor.motion.makeGesture(gesture);
    }
  }

  makeGesture(gesture: ArcadeGesture) {
    if (this.ownActor.motion.makeGesture(gesture)) {
      this.listener.handleGesture(gesture);
    }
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
    for (const { walker } of this.visitors.values()) {
      walker.move(seconds, this.walkingSpeed);
    }
    this.moveRobots(seconds);
    this.followPlayer(seconds);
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

  private moveRobots(seconds: number) {
    const actors = [this.ownActor, ...this.visitors.values()];
    for (const actor of actors) {
      const { walker, motion } = actor;
      motion.move(seconds, {
        isWalking: walker.isWalking,
        friend: findFriend(actor, actors),
      });
      if (!this.wantsLessMotion) this.showDust(actor, seconds);
    }
    for (const [index, { x, z }] of statuePlaces.entries()) {
      // They wave at whoever comes close.
      const motion = this.statueMotions[index];
      if (
        motion?.wantsToGreet &&
        measureDistance(this.own.place, { x, z }) < 13
      )
        motion.makeGesture("WAVE");
      motion?.move(seconds, { isWalking: false, friend: undefined });
    }
    for (const userId of this.stagePlaces.keys()) {
      let motion = this.ghostMotions.get(userId);
      if (!motion) {
        motion = new RobotMotion(this.wantsLessMotion);
        this.ghostMotions.set(userId, motion);
      }
      motion.move(seconds, { isWalking: false, friend: undefined });
    }
    this.particles.move(seconds);
  }

  private showDust(actor: Actor, seconds: number) {
    const { walker, motion } = actor;
    const place: Vector = [
      walker.place.x,
      motion.isInAir ? motion.currentHeight : 0,
      walker.place.z,
    ];
    for (const event of motion.takeEvents()) {
      if (event === "JUMPED") this.particles.addRing(place, 12, 3.4);
      if (event === "BOOSTED") this.particles.addRing(place, 10, 2.2);
      if (event === "LANDED") this.particles.addRing(place, 16, 4.6);
    }
    actor.secondsUntilDust -= seconds;
    if (actor.secondsUntilDust > 0) return;
    actor.secondsUntilDust = secondsPerDust;
    if (motion.isClimbing) this.particles.addSparks(place, 4);
    else if (walker.isWalking && !motion.isInAir) this.particles.addDust(place);
  }

  private followPlayer(seconds: number) {
    const share = this.wantsLessMotion
      ? 1
      : 1 - Math.exp(-seconds * cameraFollowsPerSecond);
    const { x, z } = this.own.place;
    const { followedPlace } = this;
    // Only a part of a jump, or the floor would jump instead of the player.
    const height = this.ownActor.motion.currentHeight * 0.45;
    this.followedPlace = {
      x: followedPlace.x + (x - followedPlace.x) * share,
      y: followedPlace.y + (height - followedPlace.y) * share,
      z: followedPlace.z + (z - followedPlace.z) * share,
    };
    this.speedShare +=
      ((this.own.isWalking ? 1 : 0) - this.speedShare) *
      (this.wantsLessMotion ? 0 : 1 - Math.exp(-seconds * 4));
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
    // Whoever runs sees a little more, which feels faster.
    const halfHeight =
      Math.tan(0.46 + this.speedShare * 0.035) /
      Math.min(1, aspectRatio * 1.15);
    const halfWidth = halfHeight * aspectRatio;

    const { x, y, z } = this.followedPlace;
    const behind = Math.cos(this.cameraPitch) * cameraDistance;
    const playerTarget: Vector = [x, lookingHeight + y, z];
    const playerEye: Vector = [
      x + Math.sin(this.cameraYaw) * behind,
      lookingHeight + y + Math.sin(this.cameraPitch) * cameraDistance,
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
          visibleRange.near,
          visibleRange.far,
          shift,
        ),
        createView(eye, target),
      ),
      eye,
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
    const models = [...this.hall, ...this.placeStatues()];
    const glows: Glow[] = [];
    this.placeRobots(models, glows);
    renderer.paint({
      view,
      seconds: animationTime,
      models,
      distantModels: this.placeDistance(animationTime),
      ghosts: this.placeGhosts(),
      glows,
      particles: this.particles.describe(),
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

  /** What floats in the sky */
  private placeDistance(animationTime: number): PlacedModel[] {
    const float = (index: number, speed: number, range: number) =>
      Math.sin(animationTime * speed + index * 2.1) * range;
    const placeAll = (
      models: StoredModel[],
      places: readonly { place: Vector; size: number }[],
      range: number,
    ) =>
      places.flatMap(({ place: [x, y, z], size }, index) => {
        const model = models[index % models.length];
        if (!model) return [];
        const placement = createPlacement(
          [
            x + float(index, 0.07, range * 3),
            y + float(index, 0.4, range * 0.6),
            z,
          ],
          { size, heading: index * 1.9 + float(index, 0.09, 0.4) },
        );
        return [{ model, placement }];
      });
    return [
      ...placeAll(this.islands, islandPlaces, 0.3),
      ...placeAll(this.balloons, balloonPlaces, 1),
      ...placeAll(this.clouds, cloudPlaces, 0.8),
    ];
  }

  /** The large robots look after the player. */
  private placeStatues(): PlacedModel[] {
    return statuePlaces.flatMap(({ x, z }, index) => {
      const pose = this.statueMotions[index]?.describePose();
      if (!pose) return [];
      const heading = Math.atan2(this.own.place.x - x, this.own.place.z - z);
      return placeRobot(
        this.statue,
        { x, z },
        heading,
        statueHeight,
        statueSize,
        pose,
      );
    });
  }

  private placeRobots(models: PlacedModel[], glows: Glow[]) {
    const place = (
      { walker, motion }: Actor,
      robot: AnimatedRobot,
      color: Glow["color"],
    ) => {
      const pose = motion.describePose();
      const { place } = walker;
      // The higher, the weaker
      const closeness = 1 / (1 + pose.height * 1.4);
      glows.push(
        { place, size: 0.9, color: [0, 0, 0], strength: -0.5 * closeness },
        {
          place,
          height: 0.03,
          size: 0.75 + pose.jet * 0.25,
          color,
          strength: 0.4 * closeness * pose.jet,
        },
      );
      models.push(
        ...placeRobot(robot, place, walker.heading, 0, robotSize, pose),
      );
    };
    place(
      this.ownActor,
      this.findRobot(this.ownPicture, ownRobotFineness),
      [1, 0.75, 0.35],
    );
    for (const [userId, actor] of this.visitors) {
      const robot = this.findRobot(this.looks[userId]?.picture);
      place(actor, robot, [0.45, 0.65, 1]);
    }
  }

  private placeGhosts(): PlacedModel[] {
    return [...this.stagePlaces].flatMap(([userId, index]) => {
      const { height, ...place } = placeOnStage(index);
      const pose = this.ghostMotions.get(userId)?.describePose();
      if (!pose) return [];
      const robot = this.findRobot(this.looks[userId]?.picture);
      return placeRobot(robot, place, 0, height, robotSize, pose);
    });
  }

  private findRobot(
    picture: Look["picture"],
    fineness = robotFineness,
  ): AnimatedRobot {
    const key = `${picture ?? ""} ${fineness}`;
    let robot = this.robots.get(key);
    if (!robot) {
      robot = storeRobot(this.renderer, picture, fineness);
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

    placeName(ownLabel, this.own.place, this.ownActor.motion.currentHeight);
    for (const [userId, { walker, motion }] of this.visitors) {
      placeName(createPlayerLabel(userId), walker.place, motion.currentHeight);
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

/** The nearest one, seen from somebody. */
function findFriend(
  { walker: { place, heading } }: Actor,
  actors: readonly Actor[],
): { turn: number } | undefined {
  let friend: FloorPlace | undefined;
  let nearest = friendDistance;
  for (const { walker } of actors) {
    const distance = measureDistance(place, walker.place);
    if (walker.place === place || distance >= nearest) continue;
    nearest = distance;
    friend = walker.place;
  }
  if (!friend) return undefined;
  const direction = Math.atan2(friend.x - place.x, friend.z - place.z);
  return { turn: findNearestTurn(direction - heading, 0) };
}
