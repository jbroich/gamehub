import { Link } from "react-router";

import { findCatalogGames, type CatalogGame } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { GameImage } from "../../ui/GameImage";
import { useLogin } from "../../login/LoginProvider";
import { EmptyMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { InviteCodeForm } from "../lobby/InviteCodeForm";
import { catalogTexts } from "./texts";

export function CatalogPage() {
  const texts = useTexts(catalogTexts);
  const { login, generation } = useLogin();
  const { loading, reload } = useLoading(findCatalogGames);
  return (
    <>
      <h1>{texts.title}</h1>
      {login.state === "LOGGED_IN" && <InviteCodeForm key={generation} />}
      <LoadedContent loading={loading} reload={reload}>
        {(games) =>
          games.length === 0 ? (
            <EmptyMessage>
              <p>{texts.empty}</p>
            </EmptyMessage>
          ) : (
            <ul className="tiles">
              {games.map((game) => (
                <GameTile key={game.slug} game={game} />
              ))}
            </ul>
          )
        }
      </LoadedContent>
    </>
  );
}

function GameTile({ game }: { game: CatalogGame }) {
  const texts = useTexts(catalogTexts);
  return (
    <li>
      <Link className="tile" to={`/games/${game.slug}`}>
        <GameImage slug={game.slug} name={game.name} hasImage={game.hasImage} />
        <h2>{game.name}</h2>
        <p className="muted">
          {texts.players(game.minPlayers, game.maxPlayers)}
          {game.developerName && ` · ${texts.by(game.developerName)}`}
        </p>
      </Link>
    </li>
  );
}
