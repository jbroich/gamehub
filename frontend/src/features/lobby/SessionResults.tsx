import type { SessionDetails } from "../../api/hub";
import { useLanguage, useTexts } from "../../i18n/language";
import { PlayerLane } from "../shop/PlayerLane";
import { PlayerName, PlayerPicture } from "../shop/PlayerLook";
import { useLooks } from "../shop/useLooks";
import { playTexts } from "./playTexts";

/** The hub sorts them, the best one first. */
export function SessionResults({
  results,
  celebrate,
  yourUserId,
}: {
  celebrate: boolean;
  results: SessionDetails["results"];
  yourUserId: string | undefined;
}) {
  const texts = useTexts(playTexts);
  const looks = useLooks(
    results.flatMap(({ userId }) => (userId === undefined ? [] : [userId])),
  );
  const { language } = useLanguage();
  const numbers = new Intl.NumberFormat(language);
  const winners = celebrate
    ? results.filter((result) => result.finished && result.placement === 1)
    : [];
  return (
    <div className={winners.length ? "podium" : undefined}>
      {winners.length > 0 && (
        <div className="champions" aria-label={texts.victory} role="group">
          {winners.map((winner, index) => (
            <PlayerLane
              key={winner.userId ?? index}
              name={winner.displayName ?? texts.deletedPlayer}
              look={looks[winner.userId ?? ""]}
              badges={<span className="badge">{texts.victory}</span>}
            />
          ))}
        </div>
      )}
      <ul className="results">
        {results.map((result, index) => (
          // Without a user ID after an account was deleted, and nothing moves.
          <li key={index}>
            {/* Not a numbered list, because several players can share a place. */}
            <span className="placement">{result.placement}.</span>
            {result.displayName === undefined ? (
              <strong>{texts.deletedPlayer}</strong>
            ) : (
              <>
                <PlayerPicture look={looks[result.userId ?? ""]} />
                <strong>
                  <PlayerName
                    name={result.displayName}
                    look={looks[result.userId ?? ""]}
                  />
                </strong>
              </>
            )}
            {result.userId !== undefined && result.userId === yourUserId && (
              <span>({texts.you})</span>
            )}
            {!result.finished && (
              <span className="badge">{texts.notFinished}</span>
            )}
            {result.score !== undefined && (
              <span className="score">
                {texts.points(numbers.format(result.score))}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
