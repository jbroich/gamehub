import { Link } from "react-router";

import { findOwnGames, type GameDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { GameImage } from "../../ui/GameImage";
import { EmptyMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { CreateGameForm } from "./CreateGameForm";
import { GameState, getGameName } from "./GameState";
import { developerTexts } from "./texts";

export function DeveloperPage() {
  const texts = useTexts(developerTexts);
  return (
    <>
      <h1>{texts.title}</h1>
      <RequireLogin role="DEVELOPER">
        {(profile) => (
          <div className="columns">
            <div>
              <OwnGames />
            </div>
            <CreateGameForm displayName={profile.displayName} />
          </div>
        )}
      </RequireLogin>
    </>
  );
}

function OwnGames() {
  const texts = useTexts(developerTexts);
  const { loading, reload } = useLoading(findOwnGames);
  return (
    <LoadedContent loading={loading} reload={reload}>
      {(games) =>
        games.length === 0 ? (
          <EmptyMessage>
            <h2>{texts.empty}</h2>
            <p>{texts.emptyNextSteps}</p>
          </EmptyMessage>
        ) : (
          <ul className="tiles">
            {games.map((game) => (
              <OwnGameTile key={game.slug} game={game} />
            ))}
          </ul>
        )
      }
    </LoadedContent>
  );
}

function OwnGameTile({ game }: { game: GameDetails }) {
  const name = getGameName(game);
  return (
    <li>
      <Link className="tile" to={`/developer/games/${game.slug}`}>
        <GameImage slug={game.slug} name={name} hasImage={game.hasImage} />
        <h2>{name}</h2>
        <p className="muted">{game.slug}</p>
        <GameState game={game} />
      </Link>
    </li>
  );
}
