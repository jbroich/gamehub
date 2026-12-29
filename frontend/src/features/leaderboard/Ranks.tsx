import type { Leaderboard } from "../../api/hub";
import { useLanguage, useTexts } from "../../i18n/language";
import { PlayerName, PlayerPicture, PlayerTitle } from "../shop/PlayerLook";
import "./leaderboard.css";
import { leaderboardTexts } from "./texts";

/** Players one below the other, as the hub has sorted them. */
export function Ranks({
  entries,
  hasDetails = false,
}: {
  entries: Leaderboard["entries"];
  /** Whether to show more than the points, where there is room. */
  hasDetails?: boolean;
}) {
  const texts = useTexts(leaderboardTexts);
  const { language } = useLanguage();
  const numbers = new Intl.NumberFormat(language);
  return (
    <div className="ranks">
      <table aria-label={texts.title}>
        <thead className={hasDetails ? undefined : "visually-hidden"}>
          <tr>
            <th scope="col">{texts.rank}</th>
            <th scope="col">{texts.player}</th>
            {hasDetails && (
              <>
                <th scope="col" className="number detail">
                  {texts.wins}
                </th>
                <th scope="col" className="number detail">
                  {texts.sessions}
                </th>
              </>
            )}
            <th scope="col" className="number">
              {texts.points}
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry, index) => (
            // Two players can have the same name, and nothing moves.
            <tr key={index} className={entry.you ? "you" : undefined}>
              <td className="place">{entry.rank}</td>
              <th scope="row">
                <div className="ranked-player">
                  <PlayerPicture look={entry.look} />
                  <div>
                    <PlayerName name={entry.displayName} look={entry.look} />
                    {entry.you && ` · ${texts.you}`}
                    <PlayerTitle look={entry.look} />
                  </div>
                </div>
              </th>
              {hasDetails && (
                <>
                  <td className="number detail">
                    {numbers.format(entry.wins)}
                  </td>
                  <td className="number detail">
                    {numbers.format(entry.sessions)}
                  </td>
                </>
              )}
              <td className="number">
                <b>{numbers.format(entry.points)}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
