import { useEffect, useRef, type PointerEvent } from "react";

import { useTexts } from "../../../i18n/language";
import { Icon } from "../../../ui/Icon";
import type { Look } from "../../../api/hub";
import { catalogTexts } from "../texts";
import { buildRobot } from "./model";
import { paintRobot, type Pose } from "./paintRobot";
import type { RobotModel } from "./shapes";

const stillSize = 738;
/** Enough while it moves, and fast enough for every frame. */
const movingSize = 342;
const turnDuration = 320;
const maxPitch = 0.56;

const wantsLessMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** A robot to be turned with the mouse, a finger or buttons. */
export function TurnableRobot({
  picture,
}: {
  /** From the workshop, nothing for the mascot of the hub. */
  picture?: Look["picture"];
}) {
  const texts = useTexts(catalogTexts);
  const canvas = useRef<HTMLCanvasElement>(null);
  const model = useRef<RobotModel>(undefined);
  const pose = useRef<Pose>({ yaw: -0.41, pitch: 0.078 });
  const frame = useRef(0);
  const drag = useRef<{ pointerId: number; x: number; y: number; pose: Pose }>(
    undefined,
  );

  function paint(size: number) {
    const context = canvas.current?.getContext("2d");
    if (!canvas.current || !context) return;
    if (canvas.current.width !== size) {
      canvas.current.width = size;
      canvas.current.height = size;
    }
    if (!model.current) return;
    const pixels = paintRobot(model.current, size, pose.current);
    context.putImageData(new ImageData(pixels, size), 0, 0);
  }

  useEffect(() => {
    // After the page itself is visible.
    frame.current = requestAnimationFrame(() => {
      model.current = buildRobot(picture);
      paint(stillSize);
    });
    return () => cancelAnimationFrame(frame.current);
  }, [picture]);

  function turn(angle: number) {
    cancelAnimationFrame(frame.current);
    const { yaw: startYaw, pitch } = pose.current;
    if (wantsLessMotion()) {
      pose.current = { yaw: startYaw + angle, pitch };
      paint(stillSize);
      return;
    }
    const startTime = performance.now();
    function move(time: number) {
      const progress = Math.min(
        1,
        Math.max(0, time - startTime) / turnDuration,
      );
      const eased = 1 - (1 - progress) ** 3;
      pose.current = { yaw: startYaw + angle * eased, pitch };
      paint(progress < 1 ? movingSize : stillSize);
      if (progress < 1) frame.current = requestAnimationFrame(move);
    }
    frame.current = requestAnimationFrame(move);
  }

  function startDragging(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current) return;
    cancelAnimationFrame(frame.current);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      pose: pose.current,
    };
  }

  function continueDragging(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    const { x, y, pose: startPose } = drag.current;
    const pitch = startPose.pitch + (event.clientY - y) * 0.009;
    pose.current = {
      yaw: startPose.yaw + (event.clientX - x) * 0.016,
      pitch: Math.max(-maxPitch, Math.min(maxPitch, pitch)),
    };
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => paint(movingSize));
  }

  function stopDragging(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = undefined;
    cancelAnimationFrame(frame.current);
    paint(stillSize);
  }

  return (
    <div className="turnable-robot">
      <div className="platform" />
      <canvas
        ref={canvas}
        width={stillSize}
        height={stillSize}
        aria-hidden="true"
        onPointerDown={startDragging}
        onPointerMove={continueDragging}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
      />
      <div className="turn-buttons">
        <button
          type="button"
          aria-label={texts.turnLeft}
          onClick={() => turn(-Math.PI / 4)}
        >
          <Icon name="previous" />
        </button>
        <span aria-hidden="true">360°</span>
        <button
          type="button"
          aria-label={texts.turnRight}
          onClick={() => turn(Math.PI / 4)}
        >
          <Icon name="next" />
        </button>
      </div>
    </div>
  );
}
