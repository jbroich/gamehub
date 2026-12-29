import type { CSSProperties, ReactNode } from "react";

import type { Look } from "../../api/hub";
import "./lane.css";
import {
  createPictureUrl,
  getBackgroundUrl,
  PlayerName,
  PlayerTitle,
} from "./PlayerLook";

/** The background and the robot of a player, as large as whatever is around. */
export function PlayerScene({ look }: { look: Look | undefined }) {
  return (
    <div className="scene">
      {look?.background && (
        <div
          className="scene-background"
          style={{ backgroundImage: getBackgroundUrl(look.background) }}
        />
      )}
      <img
        className="scene-robot"
        alt=""
        src={createPictureUrl(look?.picture)}
      />
      <div className="scene-shade" />
    </div>
  );
}

/** A player in the arena. */
export function PlayerLane({
  name,
  look,
  badges,
  children,
  nameAction,
}: {
  name: string;
  look?: Look | undefined;
  badges?: ReactNode;
  children?: ReactNode;
  /** Replaces the name with something to press, which covers the whole lane. */
  nameAction?: ReactNode;
}) {
  // The name becomes as large as it can be without a second line.
  const style = { "--letters": Math.max([...name].length, 3) } as CSSProperties;
  return (
    <div className="lane" data-frame={look?.frame ?? "NONE"} style={style}>
      <div className="lane-art">
        <PlayerScene look={look} />
      </div>
      <div className="lane-caption">
        <span className="lane-name">
          {nameAction ?? <PlayerName name={name} look={look} />}
        </span>{" "}
        <PlayerTitle look={look} />
      </div>{" "}
      {badges && <div className="lane-badges">{badges}</div>}
      {children}
    </div>
  );
}
