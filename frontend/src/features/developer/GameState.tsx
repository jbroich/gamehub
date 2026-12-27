import type { GameDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { developerTexts } from "./texts";

/** The name is part of the versions, so a new game only has its slug. */
export function getGameName(game: GameDetails): string {
  const activeVersion = game.versions.find(
    ({ version }) => version === game.activeVersion,
  );
  return (activeVersion ?? game.versions[0])?.name ?? game.slug;
}

/** Where the game stands, and what became of the version submitted last. */
export function GameState({ game }: { game: GameDetails }) {
  const texts = useTexts(developerTexts);
  const latestVersion = game.versions[0];

  function describeStatus(): string {
    if (game.status === "DISABLED") return texts.disabled;
    if (!game.activeVersion) return texts.notPublished;
    return texts.activeVersion(game.activeVersion);
  }

  return (
    <>
      <p className={game.status === "DISABLED" ? "error" : undefined}>
        {describeStatus()}
      </p>
      {latestVersion?.status === "REJECTED" && (
        <p className="error">{texts.latestRejected(latestVersion.version)}</p>
      )}
      {latestVersion?.status === "SUBMITTED" && (
        <p className="waiting">
          {texts.latestSubmitted(latestVersion.version)}
        </p>
      )}
      {game.updateProblem && (
        <p className="error">{texts.updateProblems[game.updateProblem]}</p>
      )}
    </>
  );
}
