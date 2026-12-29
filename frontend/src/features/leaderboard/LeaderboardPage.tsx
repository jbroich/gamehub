import { useCallback, useState, type CSSProperties } from "react";
import { Link } from "react-router";

import {
  getLeaderboard,
  type Leaderboard,
  type LeaderboardPeriod,
} from "../../api/hub";
import { useLanguage, useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { RequireLogin } from "../../login/RequireLogin";
import { EmptyMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { PlayerScene } from "../shop/PlayerLane";
import { PlayerName } from "../shop/PlayerLook";
import "./leaderboard.css";
import { Ranks } from "./Ranks";
import { leaderboardTexts } from "./texts";

const periods: LeaderboardPeriod[] = ["MONTH", "ALL"];
const podiumSize = 3;

export function LeaderboardPage() {
  const texts = useTexts(leaderboardTexts);
  const { login } = useLogin();
  const [period, setPeriod] = useState<LeaderboardPeriod>("MONTH");
  return (
    <>
      <div className="heading">
        <h1>{texts.title}</h1>
        {login.state === "LOGGED_IN" && (
          <div className="split" role="group" aria-label={texts.period}>
            {periods.map((choice) => (
              <button
                key={choice}
                type="button"
                aria-pressed={period === choice}
                onClick={() => setPeriod(choice)}
              >
                {texts[choice]}
              </button>
            ))}
          </div>
        )}
      </div>
      <RequireLogin>
        {/* Maybe nobody played the chosen game in the other period. */}
        {() => <Ranking key={period} period={period} />}
      </RequireLogin>
    </>
  );
}

function Ranking({ period }: { period: LeaderboardPeriod }) {
  const texts = useTexts(leaderboardTexts);
  /** Empty for all games together. */
  const [gameSlug, setGameSlug] = useState("");
  const leaderboard = useLoading(
    useCallback(() => getLeaderboard(period, gameSlug), [period, gameSlug]),
  );
  return (
    <LoadedContent {...leaderboard}>
      {({ games, entries }) => (
        <>
          {entries.length === 0 ? (
            <EmptyMessage>
              <p>{texts.empty}</p>
              <Link className="button" to="/">
                {texts.toGames}
              </Link>
            </EmptyMessage>
          ) : (
            <>
              <Podium entries={entries.slice(0, podiumSize)} />
              {entries.length > podiumSize && (
                <Ranks entries={entries.slice(podiumSize)} hasDetails />
              )}
            </>
          )}
          <div className="heading ranking-note">
            <p className="muted">{texts.explanation}</p>
            {games.length > 0 && (
              <div className="ranking-filter">
                <label htmlFor="ranked-game">{texts.game}</label>
                <select
                  id="ranked-game"
                  value={gameSlug}
                  onChange={(event) => setGameSlug(event.target.value)}
                >
                  <option value="">{texts.allGames}</option>
                  {games.map(({ slug, name }) => (
                    <option key={slug} value={slug}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </>
      )}
    </LoadedContent>
  );
}

function Podium({ entries }: { entries: Leaderboard["entries"] }) {
  const texts = useTexts(leaderboardTexts);
  const { language } = useLanguage();
  const numbers = new Intl.NumberFormat(language);
  return (
    <ul className="podium" aria-label={texts.podium}>
      {entries.map((entry, index) => (
        // Two players can have the same name, and nothing moves.
        <li
          key={index}
          style={
            {
              "--letters": Math.max([...entry.displayName].length, 3),
            } as CSSProperties
          }
        >
          <PlayerScene look={entry.look} />
          {/* Several players can share a place. */}
          <span className="tag">{entry.rank}.</span>{" "}
          <PlayerName name={entry.displayName} look={entry.look} />{" "}
          {entry.you && <span className="tag you">{texts.you}</span>}{" "}
          <small>
            {numbers.format(entry.points)} {texts.points}{" "}
            <span>
              {numbers.format(entry.wins)} {texts.wins} ·{" "}
              {numbers.format(entry.sessions)} {texts.sessions}
            </span>
          </small>
        </li>
      ))}
    </ul>
  );
}
