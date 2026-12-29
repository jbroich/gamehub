import { useCallback, useState } from "react";
import { Link } from "react-router";

import {
  getLeaderboard,
  type Leaderboard,
  type LeaderboardPeriod,
} from "../../api/hub";
import { useLanguage, useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { EmptyMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { PlayerLane } from "../shop/PlayerLane";
import { PlayerName, PlayerPicture, PlayerTitle } from "../shop/PlayerLook";
import { leaderboardTexts } from "./texts";

const periods: LeaderboardPeriod[] = ["MONTH", "ALL"];

export function LeaderboardPage() {
  const texts = useTexts(leaderboardTexts);
  return (
    <>
      <h1>{texts.title}</h1>
      <RequireLogin>{() => <Ranking />}</RequireLogin>
    </>
  );
}

function Ranking() {
  const texts = useTexts(leaderboardTexts);
  const [period, setPeriod] = useState<LeaderboardPeriod>("MONTH");
  /** Empty for all games together. */
  const [gameSlug, setGameSlug] = useState("");
  const leaderboard = useLoading(
    useCallback(() => getLeaderboard(period, gameSlug), [period, gameSlug]),
  );

  return (
    <div className="panel leaderboard">
      <p className="muted">{texts.explanation}</p>
      <div className="row periods" role="group" aria-label={texts.period}>
        {periods.map((choice) => (
          <button
            key={choice}
            type="button"
            aria-pressed={period === choice}
            onClick={() => {
              setPeriod(choice);
              // Maybe nobody played this game in the other period.
              setGameSlug("");
            }}
          >
            {texts[choice]}
          </button>
        ))}
      </div>
      <LoadedContent {...leaderboard}>
        {(content) => (
          <>
            {content.games.length > 0 && (
              <>
                <label htmlFor="ranked-game">{texts.game}</label>
                <select
                  id="ranked-game"
                  value={gameSlug}
                  onChange={(event) => setGameSlug(event.target.value)}
                >
                  <option value="">{texts.allGames}</option>
                  {content.games.map(({ slug, name }) => (
                    <option key={slug} value={slug}>
                      {name}
                    </option>
                  ))}
                </select>
              </>
            )}
            <Entries entries={content.entries} />
          </>
        )}
      </LoadedContent>
    </div>
  );
}

function Entries({ entries }: { entries: Leaderboard["entries"] }) {
  const texts = useTexts(leaderboardTexts);
  const { language } = useLanguage();
  const numbers = new Intl.NumberFormat(language);
  if (entries.length === 0) {
    return (
      <EmptyMessage>
        <p>{texts.empty}</p>
        <Link className="button" to="/">
          {texts.toGames}
        </Link>
      </EmptyMessage>
    );
  }
  return (
    <>
      <div className="top-three">
        {entries.slice(0, 3).map((entry, index) => (
          <PlayerLane
            key={index}
            name={entry.displayName}
            look={entry.look}
            badges={
              <span className="badge">
                {entry.rank}.{" "}
                <span className="podium-points">
                  {" "}
                  · {numbers.format(entry.points)} {texts.points}
                </span>
              </span>
            }
          />
        ))}
      </div>
      <table aria-label={texts.title}>
        <thead>
          <tr>
            <th scope="col">{texts.rank}</th>
            <th scope="col">{texts.player}</th>
            <th scope="col" className="number">
              {texts.points}
            </th>
            <th scope="col" className="number">
              {texts.wins}
            </th>
            <th scope="col" className="number">
              {texts.sessions}
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry, index) => (
            // Two players can have the same name, and nothing moves.
            <tr key={index} className={entry.you ? "you" : undefined}>
              <td>{entry.rank}.</td>
              <th scope="row">
                <div className="ranked-player">
                  <PlayerPicture look={entry.look} />
                  <div>
                    <PlayerName name={entry.displayName} look={entry.look} />
                    {entry.you && ` (${texts.you})`}
                    <PlayerTitle look={entry.look} />
                  </div>
                </div>
              </th>
              <td className="number">
                <strong>{numbers.format(entry.points)}</strong>
              </td>
              <td className="number">{numbers.format(entry.wins)}</td>
              <td className="number">{numbers.format(entry.sessions)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
