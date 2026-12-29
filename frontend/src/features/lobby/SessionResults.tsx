import type { SessionDetails } from "../../api/hub";
import { useLanguage, useTexts } from "../../i18n/language";
import { PlayerScene } from "../shop/PlayerLane";
import { PlayerName } from "../shop/PlayerLook";
import { useLooks } from "../shop/useLooks";
import { playTexts } from "./playTexts";

export type SessionResult = SessionDetails["results"][number];

/** A score like the player is used to see numbers. */
export function useScoreText(): (score: number) => string {
  const texts = useTexts(playTexts);
  const { language } = useLanguage();
  const numbers = new Intl.NumberFormat(language);
  return (score) => texts.points(numbers.format(score));
}

export function useLooksOfResults(results: SessionResult[]) {
  return useLooks(
    results.flatMap(({ userId }) => (userId === undefined ? [] : [userId])),
  );
}

/** Places on the way out of a game. The hub sorts them, the best one first. */
export function SessionResults({
  results,
  yourUserId,
}: {
  results: SessionResult[];
  yourUserId: string | undefined;
}) {
  const texts = useTexts(playTexts);
  const looks = useLooksOfResults(results);
  const describeScore = useScoreText();
  return (
    <ul className="results">
      {results.map((result, index) => {
        const look = looks[result.userId ?? ""];
        const isYou =
          result.userId !== undefined && result.userId === yourUserId;
        return (
          // Without a user ID after an account was deleted, and nothing moves.
          <li key={index} data-frame={look?.frame ?? "NONE"}>
            <PlayerScene look={look} />
            {/* Not a numbered list, because several players can share a place. */}
            <span className="placement">{result.placement}</span>
            <div>
              <strong>
                {result.displayName === undefined ? (
                  texts.deletedPlayer
                ) : (
                  <PlayerName name={result.displayName} look={look} />
                )}
              </strong>{" "}
              <small>
                {[
                  isYou && texts.you,
                  result.score !== undefined && describeScore(result.score),
                  !result.finished && texts.notFinished,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
