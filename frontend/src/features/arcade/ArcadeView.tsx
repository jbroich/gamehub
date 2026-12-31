import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react";

import type {
  ArcadeDetails,
  ArcadeGesture,
  ArcadeWalk,
  Look,
  PublicLobby,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { PlayerName } from "../shop/PlayerLook";
import { arcadeTexts } from "./texts";
import { createRenderer } from "./world/ArcadeRenderer";
import {
  ArcadeWorld,
  createPlayerLabel,
  createPortalLabel,
  ownLabel,
  stageLabel,
  type ArcadeSpot,
  type Direction,
  type LabelPlace,
} from "./world/ArcadeWorld";
import type { MonitorGame } from "./world/MonitorPicture";

/** By the place of the key, so that they are next to each other on every keyboard. */
const directions: Record<string, Direction> = {
  ArrowUp: "FORWARD",
  ArrowDown: "BACK",
  ArrowLeft: "LEFT",
  ArrowRight: "RIGHT",
  KeyW: "FORWARD",
  KeyS: "BACK",
  KeyA: "LEFT",
  KeyD: "RIGHT",
};
const gestures: Record<string, ArcadeGesture> = {
  Space: "JUMP",
  Digit1: "WAVE",
  Digit2: "DANCE",
  Digit3: "LAUGH",
};
const cameraTurns: Record<string, number> = { KeyQ: -0.2, KeyE: 0.2 };

/** A finger never stays exactly at one place. */
const longestTap = 8;
const turnPerPixel = 0.006;
/** Names get smaller with the distance, but never too small to read. */
const fullSizeDistance = 9;

export interface ArcadeControls {
  walkToMonitor: () => void;
  /** Away from the monitor or the portal that the player stands in front of. */
  leaveSpot: () => void;
  makeGesture: (gesture: ArcadeGesture) => void;
  /** Nothing without 3D. */
  describeWalk: () => ArcadeWalk | undefined;
}

/** The arcade in 3D, and how to walk through it. */
export function ArcadeView({
  games,
  chosenSlug,
  lobbies,
  arcade,
  looks,
  ownName,
  ownLook,
  onWalk,
  onGesture,
  onSpotChange,
  onGameChoice,
  onUnavailable,
  controls,
}: {
  /** What the monitor shows */
  games: MonitorGame[];
  chosenSlug: string | undefined;
  /** Those that somebody can join, each has a portal. */
  lobbies: PublicLobby[];
  arcade: ArcadeDetails | undefined;
  looks: Record<string, Look>;
  ownName: string;
  ownLook: Look;
  /** These functions have to be stable. */
  onWalk: () => void;
  onGesture: (gesture: ArcadeGesture) => void;
  onSpotChange: (spot: ArcadeSpot | undefined) => void;
  onGameChoice: (slug: string) => void;
  /** The browser cannot show it, or not anymore. */
  onUnavailable: () => void;
  controls: Ref<ArcadeControls>;
}) {
  const texts = useTexts(arcadeTexts);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [world, setWorld] = useState<ArcadeWorld>();
  const labels = useRef(new Map<string, HTMLElement>());
  const drag = useRef<{
    pointerId: number;
    x: number;
    y: number;
    distance: number;
  }>(undefined);

  useImperativeHandle(
    controls,
    () => ({
      walkToMonitor: () => world?.walkToMonitor(),
      leaveSpot: () => {
        world?.leaveSpot();
        canvas.current?.focus({ preventScroll: true });
      },
      makeGesture: (gesture) => {
        world?.makeGesture(gesture);
        // So that the keys keep working
        canvas.current?.focus({ preventScroll: true });
      },
      describeWalk: () => world?.describeWalk(),
    }),
    [world],
  );

  // Before anybody sees the page, because it looks different without 3D.
  useLayoutEffect(() => {
    const currentCanvas = canvas.current;
    if (!currentCanvas) return;
    const renderer = createRenderer(currentCanvas);
    if (!renderer) {
      onUnavailable();
      return;
    }
    const newWorld = new ArcadeWorld(
      currentCanvas,
      renderer,
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      {
        handleWalk: onWalk,
        handleGesture: onGesture,
        handleSpotChange: onSpotChange,
        handleGameChoice: onGameChoice,
        placeLabel: (label, place) => {
          const element = labels.current.get(label);
          if (element) moveLabel(element, place);
        },
      },
    );
    newWorld.start();
    setWorld(newWorld);
    currentCanvas.addEventListener("webglcontextlost", onUnavailable);
    // After the layout has moved the focus to the page.
    const focusFrame = requestAnimationFrame(() =>
      currentCanvas.focus({ preventScroll: true }),
    );
    return () => {
      currentCanvas.removeEventListener("webglcontextlost", onUnavailable);
      cancelAnimationFrame(focusFrame);
      newWorld.stop();
    };
  }, [onWalk, onGesture, onSpotChange, onGameChoice, onUnavailable]);

  useEffect(
    () => world?.setGames(games, chosenSlug),
    [world, games, chosenSlug],
  );
  useEffect(() => world?.setLobbies(lobbies), [world, lobbies]);
  useEffect(() => {
    if (arcade) world?.setArcade(arcade);
  }, [world, arcade]);
  useEffect(
    () => world?.setLooks(looks, ownLook.picture),
    [world, looks, ownLook],
  );
  useEffect(() => {
    const releaseAll = () => world?.releaseAllDirections();
    window.addEventListener("blur", releaseAll);
    return () => window.removeEventListener("blur", releaseAll);
  }, [world]);

  function pressKey(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const direction = directions[event.code];
    const cameraTurn = cameraTurns[event.code];
    const gesture = gestures[event.code];
    if (event.code === "Escape") world?.leaveSpot();
    else if (gesture) {
      // Holding the key is not pressing it again.
      if (!event.repeat) world?.makeGesture(gesture);
    } else if (direction) world?.pressDirection(direction);
    else if (cameraTurn) world?.turnCamera(cameraTurn, 0);
    else return;
    // Otherwise the arrows would scroll the page.
    event.preventDefault();
  }

  function releaseKey(event: KeyboardEvent) {
    const direction = directions[event.code];
    if (direction) world?.releaseDirection(direction);
  }

  function startPointing(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      distance: 0,
    };
  }

  function continuePointing(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    const { x, y, distance } = drag.current;
    const [right, down] = [event.clientX - x, event.clientY - y];
    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      distance: distance + Math.hypot(right, down),
    };
    if (drag.current.distance > longestTap) {
      world?.turnCamera(-right * turnPerPixel, down * turnPerPixel);
    }
  }

  function stopPointing(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    const wasTap = drag.current.distance <= longestTap;
    drag.current = undefined;
    if (!wasTap || event.type === "pointercancel") return;
    const { left, top } = event.currentTarget.getBoundingClientRect();
    world?.pointAt(event.clientX - left, event.clientY - top);
  }

  const keepLabel = useCallback((label: string, element: HTMLElement) => {
    labels.current.set(label, element);
    return () => {
      labels.current.delete(label);
    };
  }, []);

  return (
    <div className="arcade-view">
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-label={texts.view}
        onKeyDown={pressKey}
        onKeyUp={releaseKey}
        onBlur={() => world?.releaseAllDirections()}
        onPointerDown={startPointing}
        onPointerMove={continuePointing}
        onPointerUp={stopPointing}
        onPointerCancel={stopPointing}
      />
      {/* The lists next to it say the same. */}
      <div className="arcade-labels" aria-hidden="true">
        {lobbies.map(({ id, game, members }) => (
          <Label
            key={id}
            label={createPortalLabel(id)}
            keep={keepLabel}
            kind="portal"
          >
            {game.name}
            <small>
              {members.find(({ host }) => host)?.displayName} {members.length}/
              {game.maxPlayers}
            </small>
          </Label>
        ))}
        {(arcade?.elsewhere.length ?? 0) > 0 && (
          <Label label={stageLabel} keep={keepLabel} kind="stage">
            {texts.elsewhere}
          </Label>
        )}
        {arcade?.elsewhere.map(({ userId, displayName }) => (
          <Label
            key={userId}
            label={createPlayerLabel(userId)}
            keep={keepLabel}
            kind="ghost"
          >
            <PlayerName name={displayName} look={looks[userId]} />
          </Label>
        ))}
        {arcade?.visitors.map(({ userId, displayName }) => (
          <Label
            key={userId}
            label={createPlayerLabel(userId)}
            keep={keepLabel}
            kind="visitor"
          >
            <PlayerName name={displayName} look={looks[userId]} />
          </Label>
        ))}
        <Label label={ownLabel} keep={keepLabel} kind="visitor">
          <PlayerName name={ownName} look={ownLook} />
        </Label>
      </div>
    </div>
  );
}

/** Text is only sharp outside of the canvas. The world moves it in every picture. */
function Label({
  label,
  kind,
  keep,
  children,
}: {
  label: string;
  kind: "portal" | "stage" | "ghost" | "visitor";
  keep: (label: string, element: HTMLElement) => () => void;
  children: ReactNode;
}) {
  const keepElement = useCallback(
    (element: HTMLSpanElement) => keep(label, element),
    [keep, label],
  );
  return (
    <span ref={keepElement} className="arcade-label" data-kind={kind} hidden>
      {children}
    </span>
  );
}

function moveLabel(element: HTMLElement, place: LabelPlace) {
  element.hidden = !place;
  if (!place) return;
  const size = Math.max(0.65, Math.min(1.1, fullSizeDistance / place.distance));
  element.style.transform = `translate(${place.x.toFixed(1)}px, ${place.y.toFixed(1)}px) translate(-50%, -100%) scale(${size.toFixed(2)})`;
  element.style.zIndex = String(1000 - Math.round(place.distance * 10));
}
