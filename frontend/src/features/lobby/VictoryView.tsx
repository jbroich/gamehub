import type { CSSProperties } from "react";
import { Link } from "react-router";

import type { LobbyDetails, SessionDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { Icon } from "../../ui/Icon";
import { StageBar } from "../../ui/StageBar";
import { SessionReward } from "../achievements/SessionReward";
import { PlayerScene } from "../shop/PlayerLane";
import { playTexts } from "./playTexts";
import {
  SessionResults,
  useLooksOfResults,
  useScoreText,
} from "./SessionResults";

/** Nobody wins a game that nobody finished. */
export const findWinners = (session: SessionDetails) =>
  session.status === "COMPLETED"
    ? session.results.filter(
        ({ finished, placement }) => finished && placement === 1,
      )
    : [];

export const hasTakenPart = (session: SessionDetails, yourUserId?: string) =>
  yourUserId !== undefined &&
  session.results.some(({ userId }) => userId === yourUserId);

const confettiCount = 34;

/** Celebrates the end of a game, until the players want another one. */
export function VictoryView({
  lobby,
  session,
  onPlayAgain,
}: {
  lobby: LobbyDetails;
  session: SessionDetails;
  onPlayAgain: () => void;
}) {
  const texts = useTexts(playTexts);
  const describeScore = useScoreText();
  const yourUserId = lobby.members.find((member) => member.you)?.userId;
  const winners = findWinners(session);
  const others = session.results.filter((result) => !winners.includes(result));
  const looks = useLooksOfResults(session.results);
  const headline = texts.wins(
    winners.map(({ displayName }) => displayName ?? texts.deletedPlayer),
  );
  const score = winners[0]?.score;
  return (
    <>
      <section className={others.length > 0 ? "victory" : "victory shared"}>
        <div className="champions">
          {winners.map((winner, index) => (
            <div className="champion" key={winner.userId ?? index}>
              <PlayerScene look={looks[winner.userId ?? ""]} />
            </div>
          ))}
          <div className="confetti" aria-hidden="true">
            {Array.from({ length: confettiCount }, (_, index) => (
              <i
                key={index}
                style={{
                  left: `${(index * 87) % 100}%`,
                  top: `${(index * 41) % 100}%`,
                  rotate: `${index * 72}deg`,
                }}
              />
            ))}
          </div>
          <h2 style={{ "--letters": headline.length } as CSSProperties}>
            {headline}
          </h2>
          {score !== undefined && <p className="tag">{describeScore(score)}</p>}
        </div>
        {others.length > 0 && (
          <div className="placements">
            <h3>{texts.placements}</h3>
            <SessionResults results={others} yourUserId={yourUserId} />
          </div>
        )}
      </section>
      <StageBar
        icon="trophy"
        message={
          hasTakenPart(session, yourUserId) ? (
            <SessionReward sessionId={session.id} />
          ) : (
            <strong>{texts.roundOver}</strong>
          )
        }
      >
        <Link to="/shop" className="button pale">
          {texts.workshop}
        </Link>
        <button type="button" className="primary" onClick={onPlayAgain}>
          {texts.replay}
          <Icon name="go" />
        </button>
      </StageBar>
    </>
  );
}
