import type { ArcadeGesture } from "../../../api/hub";

/** How the eyes and the mouth look. The own ones are those of the costume. */
export type Eyes = "OWN" | "HAPPY" | "WIDE" | "CLOSED" | "SQUINTING";
export type Mouth = "OWN" | "GRINNING" | "OPEN" | "SMALL";

/** Everything about a robot that is not its place, for one picture. */
export interface RobotPose {
  /** Above the floor, in meters. */
  height: number;
  /** 0 is its normal height, more is taller and thinner. */
  stretch: number;
  lean: number;
  roll: number;
  spin: number;
  head: { turnX: number; turnY: number; turnZ: number };
  /** How far each arm is lifted to the side, and how far it swings forward. */
  rightArm: { lift: number; swing: number };
  leftArm: { lift: number; swing: number };
  eyes: Eyes;
  mouth: Mouth;
  /** From 0, closed, to 1, open. */
  eyeOpening: number;
  /** Where the eyes look, in the size of the face. */
  gaze: { x: number; y: number };
  /** How long the flame below the robot is. */
  jet: number;
}

/** What happened in the last step, for example to show dust. */
export type RobotEvent = "JUMPED" | "BOOSTED" | "LANDED";

export interface MotionSurroundings {
  isWalking: boolean;
  /** Where the nearest player is, seen from the robot: 0 is straight ahead. */
  friend: { turn: number } | undefined;
}

const jumpSpeed = 8.2;
const gravity = 21;
const longestFlyingStep = 1 / 240;
/** The second one starts in the air. */
const jumpsUntilLanding = 2;
const gestureSeconds: Record<Exclude<ArcadeGesture, "JUMP">, number> = {
  WAVE: 1.9,
  DANCE: 3.2,
  LAUGH: 2,
};
const secondsUntilSleepy = 28;

/** What robots do on their own while nothing happens. */
const pastimes = ["LOOK_AROUND", "TILT", "GRIN", "WONDER", "SCRATCH"] as const;
type Pastime = (typeof pastimes)[number];
const pastimeSeconds = 1.8;

/** Goes towards a goal like on a spring, and a little too far. */
class Spring {
  value = 0;
  private speed = 0;

  constructor(
    private readonly stiffness: number,
    private readonly damping: number,
  ) {}

  push(speed: number) {
    this.speed += speed;
  }

  move(goal: number, seconds: number) {
    // In small steps, or a long pause would make it explode.
    const stepCount = Math.max(1, Math.ceil(seconds / 0.012));
    const step = seconds / stepCount;
    for (let index = 0; index < stepCount; index++) {
      this.speed +=
        ((goal - this.value) * this.stiffness - this.speed * this.damping) *
        step;
      this.value += this.speed * step;
    }
  }
}

const limit = (value: number, most: number) =>
  Math.max(-most, Math.min(most, value));

/** How one robot jumps, waves and looks, wherever it is. */
export class RobotMotion {
  private height = 0;
  private climbingSpeed = 0;
  private jumpCount = 0;
  private boost = 0;

  private readonly stretch = new Spring(260, 15);
  private readonly lean = new Spring(120, 13);
  private readonly headTurn = new Spring(70, 13);
  private readonly headTilt = new Spring(90, 9);
  private readonly rightLift = new Spring(170, 14);
  private readonly leftLift = new Spring(170, 14);

  private seconds: number;
  private stride = 0;
  private walkingShare = 0;
  private idleSeconds = 0;
  private landedSeconds = 10;
  private secondsUntilBlink: number;
  private secondsUntilPastime: number;
  private pastime: Pastime | undefined;
  private pastimeSide = 1;
  private gesture: Exclude<ArcadeGesture, "JUMP"> | undefined;
  private gestureTime = 0;
  private friendTurn: number | undefined;
  private events: RobotEvent[] = [];

  /**
   * @param isCalm only does what somebody asks for, and only as much as needed
   * @param random from 0 to 1, so that robots do not all move the same way
   */
  constructor(
    private readonly isCalm = false,
    private readonly random: () => number = Math.random,
  ) {
    this.seconds = random() * 10;
    this.secondsUntilBlink = 1 + random() * 3;
    this.secondsUntilPastime = 2 + random() * 5;
  }

  get isInAir(): boolean {
    return this.height > 0 || this.climbingSpeed > 0;
  }

  get isClimbing(): boolean {
    return this.climbingSpeed > 2;
  }

  /** Above the floor, in meters. */
  get currentHeight(): number {
    return this.height;
  }

  /** Not all the time, or it would get annoying. */
  get wantsToGreet(): boolean {
    return !this.isCalm && this.gesture === undefined && this.idleSeconds > 7;
  }

  /** Returns whether it worked: nobody jumps a third time in the air. */
  makeGesture(gesture: ArcadeGesture): boolean {
    this.idleSeconds = 0;
    this.pastime = undefined;
    if (gesture !== "JUMP") {
      this.gesture = gesture;
      this.gestureTime = 0;
      return true;
    }
    if (this.jumpCount >= jumpsUntilLanding) return false;
    this.jumpCount++;
    this.climbingSpeed = jumpSpeed;
    this.boost = 1;
    this.stretch.push(this.jumpCount === 1 ? 3.4 : 2.2);
    this.events.push(this.jumpCount === 1 ? "JUMPED" : "BOOSTED");
    return true;
  }

  /** Everything since the last time. */
  takeEvents(): RobotEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }

  move(seconds: number, { isWalking, friend }: MotionSurroundings) {
    this.seconds += seconds;
    // In small steps, so that slow devices jump as high as fast ones.
    const stepCount = Math.max(1, Math.ceil(seconds / longestFlyingStep));
    for (let step = 0; step < stepCount; step++) this.fly(seconds / stepCount);
    this.landedSeconds += seconds;
    this.boost = Math.max(0, this.boost - seconds * 2.6);
    this.friendTurn = friend?.turn;

    const blend = 1 - Math.exp(-seconds * 12);
    this.walkingShare += ((isWalking ? 1 : 0) - this.walkingShare) * blend;
    this.stride += seconds * 15 * this.walkingShare;
    this.idleSeconds =
      isWalking || this.isInAir ? 0 : this.idleSeconds + seconds;

    if (this.gesture) {
      this.gestureTime += seconds;
      if (this.gestureTime > gestureSeconds[this.gesture]) {
        this.gesture = undefined;
      }
    }
    this.secondsUntilBlink -= seconds;
    if (this.secondsUntilBlink < -0.16) {
      // Sometimes twice in a row
      this.secondsUntilBlink =
        this.random() < 0.2 ? 0.1 : 1.5 + this.random() * 4;
    }
    this.passTime(seconds, isWalking);

    this.stretch.move(0, seconds);
    this.lean.move(isWalking ? 0.34 : 0, seconds);
    const { turn, tilt } = this.findHeadGoal();
    this.headTurn.move(turn, seconds);
    this.headTilt.move(tilt, seconds);
    const { right, left } = this.findArmGoals();
    this.rightLift.move(right, seconds);
    this.leftLift.move(left, seconds);
  }

  private fly(seconds: number) {
    if (!this.isInAir) return;
    this.climbingSpeed -= gravity * seconds;
    this.height += this.climbingSpeed * seconds;
    if (this.height > 0) return;
    // The harder it lands, the flatter it gets.
    this.stretch.push(Math.max(-6, this.climbingSpeed * 0.5));
    this.height = 0;
    this.climbingSpeed = 0;
    this.jumpCount = 0;
    this.landedSeconds = 0;
    this.events.push("LANDED");
  }

  private passTime(seconds: number, isWalking: boolean) {
    this.secondsUntilPastime -= seconds;
    if (this.isCalm || isWalking || this.isInAir || this.gesture) {
      this.pastime = undefined;
      this.secondsUntilPastime = Math.max(this.secondsUntilPastime, 1.5);
      return;
    }
    if (this.secondsUntilPastime < -pastimeSeconds) {
      this.pastime = undefined;
      this.secondsUntilPastime = 2.5 + this.random() * 5;
    } else if (this.secondsUntilPastime < 0 && !this.pastime) {
      this.pastime =
        pastimes[Math.floor(this.random() * pastimes.length)] ?? "TILT";
      this.pastimeSide = this.random() < 0.5 ? -1 : 1;
    }
  }

  private get isSleepy() {
    return this.idleSeconds > secondsUntilSleepy && !this.gesture;
  }

  private findHeadGoal(): { turn: number; tilt: number } {
    const beat = Math.sin(this.gestureTime * 11);
    if (this.gesture === "WAVE") return { turn: 0, tilt: 0.16 };
    if (this.gesture === "DANCE") return { turn: 0, tilt: beat * 0.24 };
    if (this.gesture === "LAUGH")
      return { turn: beat * 0.08, tilt: beat * 0.05 };
    if (this.isSleepy) return { turn: 0, tilt: 0.13 };
    if (this.pastime === "LOOK_AROUND") {
      const isSecondHalf = this.secondsUntilPastime < -pastimeSeconds / 2;
      return {
        turn: (isSecondHalf ? -0.75 : 0.75) * this.pastimeSide,
        tilt: 0,
      };
    }
    if (this.pastime === "TILT" || this.pastime === "SCRATCH") {
      return { turn: 0, tilt: 0.26 * this.pastimeSide };
    }
    if (this.friendTurn !== undefined && this.walkingShare < 0.5) {
      return { turn: limit(this.friendTurn, 1), tilt: 0 };
    }
    return { turn: 0, tilt: 0 };
  }

  private findArmGoals(): { right: number; left: number } {
    const both = (lift: number) => ({ right: lift, left: lift });
    // Like a bird that has never flown before
    if (this.isInAir) {
      return this.climbingSpeed > 1
        ? both(2.15)
        : both(1.35 + 0.7 * Math.sin(this.seconds * 34));
    }
    if (this.gesture === "WAVE") {
      return {
        right: 2 + 0.45 * Math.sin(this.gestureTime * 13),
        left: 0.1,
      };
    }
    if (this.gesture === "DANCE") {
      const isRightUp = Math.sin(this.gestureTime * 5.5) > 0;
      return { right: isRightUp ? 2.2 : 0.6, left: isRightUp ? 0.6 : 2.2 };
    }
    if (this.gesture === "LAUGH") return both(0.75);
    if (this.pastime === "SCRATCH") {
      const lift = 2.3 + 0.18 * Math.sin(this.seconds * 24);
      return this.pastimeSide > 0
        ? { right: 0, left: lift }
        : { right: lift, left: 0 };
    }
    if (this.pastime === "WONDER") return both(0.9);
    return both(0.12 * this.walkingShare + 0.05 * Math.sin(this.seconds * 2));
  }

  private findFace(): { eyes: Eyes; mouth: Mouth } {
    if (this.isInAir) {
      return this.climbingSpeed > 0
        ? { eyes: "HAPPY", mouth: "GRINNING" }
        : { eyes: "WIDE", mouth: "OPEN" };
    }
    if (this.gesture === "LAUGH")
      return { eyes: "SQUINTING", mouth: "GRINNING" };
    if (this.gesture) return { eyes: "HAPPY", mouth: "GRINNING" };
    if (this.landedSeconds < 0.22) return { eyes: "SQUINTING", mouth: "SMALL" };
    if (this.landedSeconds < 0.8) return { eyes: "HAPPY", mouth: "GRINNING" };
    if (this.walkingShare > 0.5) return { eyes: "OWN", mouth: "GRINNING" };
    if (this.isSleepy) {
      // Nods off, and is awake again for a moment.
      return Math.sin(this.idleSeconds * 0.7) > 0.93
        ? { eyes: "WIDE", mouth: "SMALL" }
        : { eyes: "CLOSED", mouth: "SMALL" };
    }
    switch (this.pastime) {
      case "GRIN":
        return { eyes: "HAPPY", mouth: "GRINNING" };
      case "WONDER":
        return { eyes: "WIDE", mouth: "OPEN" };
      case "SCRATCH":
        return { eyes: "OWN", mouth: "SMALL" };
      default:
        return { eyes: "OWN", mouth: "OWN" };
    }
  }

  describePose(): RobotPose {
    const { seconds, walkingShare, gesture, gestureTime } = this;
    const step = this.isCalm ? 0 : Math.sin(this.stride);
    const isDancing = gesture === "DANCE";
    const hop = isDancing ? Math.abs(Math.sin(gestureTime * 5.5)) * 0.32 : 0;
    const shaking =
      gesture === "LAUGH" ? Math.sin(gestureTime * 38) * 0.035 : 0;
    const spin =
      isDancing && !this.isCalm
        ? turnOnce(gestureTime / gestureSeconds.DANCE)
        : 0;
    const breath = this.isCalm ? 0 : Math.sin(seconds * 2.4) * 0.012;
    const flyingLean = this.isInAir
      ? limit(this.climbingSpeed * -0.02, 0.2)
      : 0;
    const swing = step * 1.05 * walkingShare;
    return {
      height:
        this.height +
        hop +
        Math.abs(step) * 0.09 * walkingShare +
        shaking * 0.6,
      stretch: limit(
        this.stretch.value +
          breath +
          (Math.abs(step) - 0.5) * 0.09 * walkingShare +
          shaking,
        0.42,
      ),
      lean: this.lean.value + flyingLean - (gesture === "LAUGH" ? 0.16 : 0),
      roll: step * 0.07 * walkingShare + (isDancing ? step * 0.1 : 0),
      spin,
      head: {
        // Looks ahead although the body leans
        turnX: this.lean.value * -0.65 + (this.isSleepy ? 0.2 : 0),
        turnY: this.headTurn.value,
        turnZ: this.headTilt.value - step * 0.05 * walkingShare,
      },
      rightArm: { lift: this.rightLift.value, swing },
      leftArm: { lift: this.leftLift.value, swing: -swing },
      ...this.findFace(),
      eyeOpening:
        this.secondsUntilBlink < 0 && this.secondsUntilBlink > -0.16 ? 0.08 : 1,
      gaze: {
        x: limit(this.headTurn.value * 0.07, 0.06),
        y: this.isInAir ? 0.03 : 0,
      },
      jet:
        0.45 +
        0.35 * walkingShare +
        1.5 * this.boost +
        (this.isInAir ? 0.35 : 0) +
        0.08 * Math.sin(seconds * 47),
    };
  }
}

/** One whole turn in the middle of a gesture. */
function turnOnce(share: number): number {
  const turned = Math.max(0, Math.min(1, (share - 0.42) / 0.3));
  return turned * turned * (3 - 2 * turned) * 2 * Math.PI;
}
