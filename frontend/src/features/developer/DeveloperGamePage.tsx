import { useCallback } from "react";
import { Link, useParams } from "react-router";

import { findOwnGames, HubError, type GameDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { DescriptionForm } from "./DescriptionForm";
import { GameState, getGameName } from "./GameState";
import { ImageForm } from "./ImageForm";
import { ManifestForm } from "./ManifestForm";
import { developerTexts } from "./texts";
import { VersionList } from "./VersionList";

export function DeveloperGamePage() {
  const { slug = "" } = useParams();
  const texts = useTexts(developerTexts);
  return (
    <>
      <Link to="/developer">← {texts.back}</Link>
      <RequireLogin role="DEVELOPER">
        {() => <OwnGame key={slug} slug={slug} />}
      </RequireLogin>
    </>
  );
}

/** The hub only has a call for all own games together. */
async function getOwnGame(slug: string): Promise<GameDetails> {
  const ownGames = await findOwnGames();
  const game = ownGames.find((ownGame) => ownGame.slug === slug);
  if (!game) throw new HubError("GAME_NOT_FOUND");
  return game;
}

function OwnGame({ slug }: { slug: string }) {
  const texts = useTexts(developerTexts);
  const loadGame = useCallback(() => getOwnGame(slug), [slug]);
  const { loading, reload } = useLoading(loadGame);
  return (
    <LoadedContent loading={loading} reload={reload}>
      {(game) => (
        <>
          <header className="own-game">
            <h1>{getGameName(game)}</h1>
            <p className="muted">
              {texts.slug}: <code>{game.slug}</code>
            </p>
            <GameState game={game} />
            {game.status === "DISABLED" && <p>{texts.disabledHint}</p>}
            {game.automaticUpdates && <p>{texts.automaticUpdates}</p>}
          </header>
          <div className="columns">
            <div>
              <VersionList game={game} reload={reload} />
              <ManifestForm
                slug={game.slug}
                isApprovalNeeded={!game.automaticUpdates}
                reload={reload}
              />
            </div>
            <div>
              <DescriptionForm game={game} reload={reload} />
              <ImageForm game={game} reload={reload} />
            </div>
          </div>
        </>
      )}
    </LoadedContent>
  );
}
