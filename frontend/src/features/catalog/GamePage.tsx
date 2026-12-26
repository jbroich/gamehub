import { useCallback } from "react";
import { Link, useParams } from "react-router";

import { getCatalogGame, type CatalogGame } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { GameImage } from "../../ui/GameImage";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { CreateLobby } from "../lobby/CreateLobby";
import { catalogTexts } from "./texts";

export function GamePage() {
  const { slug = "" } = useParams();
  const texts = useTexts(catalogTexts);
  const loadGame = useCallback(() => getCatalogGame(slug), [slug]);
  const { loading, reload } = useLoading(loadGame);
  return (
    <>
      <Link to="/">← {texts.back}</Link>
      <LoadedContent loading={loading} reload={reload}>
        {(game) => <GameInformation game={game} />}
      </LoadedContent>
    </>
  );
}

function GameInformation({ game }: { game: CatalogGame }) {
  const texts = useTexts(catalogTexts);
  return (
    <article className="game">
      <GameImage slug={game.slug} name={game.name} hasImage={game.hasImage} />
      <div>
        <h1>{game.name}</h1>
        <dl className="facts">
          <dt>{texts.playerCount}</dt>
          <dd>{texts.players(game.minPlayers, game.maxPlayers)}</dd>
          {game.developerName && (
            <>
              <dt>{texts.developer}</dt>
              <dd>{game.developerName}</dd>
            </>
          )}
          <dt>{texts.version}</dt>
          <dd>{game.version}</dd>
        </dl>
        {game.description ? (
          <p className="description">{game.description}</p>
        ) : (
          <p className="muted">{texts.noDescription}</p>
        )}
        <CreateLobby gameSlug={game.slug} />
      </div>
    </article>
  );
}
