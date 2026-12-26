import type { SessionDetails } from "../../api/hub";
import { useLanguage, useTexts } from "../../i18n/language";
import { playTexts } from "./playTexts";

/** The hub sorts them, the best one first. */
export function SessionResults({
  results,
  yourUserId,
}: {
  results: SessionDetails["results"];
  yourUserId: string | undefined;
}) {
  const texts = useTexts(playTexts);
  const { language } = useLanguage();
  const numbers = new Intl.NumberFormat(language);
  return (
    <ul className="results">
      {results.map((result, index) => (
        // Without a user ID after an account was deleted, and nothing moves.
        <li key={index}>
          {/* Not a numbered list, because several players can share a place. */}
          <span className="placement">{result.placement}.</span>
          <strong>{result.displayName ?? texts.deletedPlayer}</strong>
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
  );
}
