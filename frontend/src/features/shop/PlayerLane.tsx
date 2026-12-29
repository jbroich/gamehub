import type { ReactNode } from "react";
import type { Look } from "../../api/hub";
import {
  createPictureUrl,
  getBackgroundUrl,
  PlayerName,
  PlayerTitle,
} from "./PlayerLook";

export function PlayerLane({
  name,
  look,
  badges,
  children,
  nameAction,
}: {
  name: string;
  look?: Look;
  badges?: ReactNode;
  children?: ReactNode;
  nameAction?: ReactNode;
}) {
  return (
    <div className="lane" data-frame={look?.frame}>
      <div
        className="lane-scene"
        style={{ backgroundImage: getBackgroundUrl(look?.background) }}
      >
        <img alt="" src={createPictureUrl(look?.picture)} />
        <div className="lane-caption">
          <span
            className="lane-name"
            data-length={
              name.length > 14 ? "long" : name.length > 7 ? "medium" : "short"
            }
          >
            {nameAction ?? <PlayerName name={name} look={look} />}
          </span>{" "}
          <PlayerTitle look={look} />{" "}
          {badges && <span className="lane-badges">{badges}</span>}
          {children}
        </div>
      </div>
    </div>
  );
}
