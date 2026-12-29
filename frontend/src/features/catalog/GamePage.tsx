import { useCallback } from "react";
import { Link, useParams } from "react-router";

import {
  getCatalogGame,
  getLeaderboard,
  type CatalogGame,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { useLoginUrl } from "../../login/useLoginUrl";
import { GameImage } from "../../ui/GameImage";
import { Icon } from "../../ui/Icon";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { Ranks } from "../leaderboard/Ranks";
import { lobbyTexts } from "../lobby/texts";
import "./catalog.css";
import { catalogTexts } from "./texts";

export function GamePage() {
  const { slug = "" } = useParams();
  const texts = useTexts(catalogTexts);
  const { login } = useLogin();
  const loadGame = useCallback(() => getCatalogGame(slug), [slug]);
  const { loading, reload } = useLoading(loadGame);
  return (
    <>
      <Link className="back-link" to="/">
        <Icon name="back" />
        {texts.allGames}
      </Link>
      <LoadedContent loading={loading} reload={reload}>
        {(game) => (
          <>
            <GameInformation game={game} />
            {login.state === "LOGGED_IN" && <TopThree gameSlug={game.slug} />}
          </>
        )}
      </LoadedContent>
    </>
  );
}

function GameInformation({ game }: { game: CatalogGame }) {
  const texts = useTexts(catalogTexts);
  const lobby = useTexts(lobbyTexts);
  const { login } = useLogin();
  const loginUrl = useLoginUrl();
  return (
    <article className="game">
      <GameImage slug={game.slug} name={game.name} hasImage={game.hasImage} />
      <div>
        <h1>{game.name}</h1>
        <p className="muted">
          <Icon name="people" />{" "}
          {[
            texts.players(game.minPlayers, game.maxPlayers),
            game.developerName && texts.by(game.developerName),
            texts.version(game.version),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className={game.description ? "description" : "muted"}>
          {game.description || texts.noDescription}
        </p>
        {login.state === "LOGGED_IN" && (
          <Link className="button primary" to={`/lobby/new?game=${game.slug}`}>
            {texts.newLobby}
            <Icon name="arrow" />
          </Link>
        )}
        {login.state === "LOGGED_OUT" && (
          <a className="button primary" href={loginUrl}>
            {lobby.logInToCreate}
          </a>
        )}
      </div>
    </article>
  );
}

/** Nothing until somebody has played. Nobody misses a game because of it. */
function TopThree({ gameSlug }: { gameSlug: string }) {
  const texts = useTexts(catalogTexts);
  const { loading } = useLoading(
    useCallback(() => getLeaderboard("MONTH", gameSlug), [gameSlug]),
  );
  if (loading.state !== "LOADED" || loading.content.entries.length === 0) {
    return null;
  }
  return (
    <section>
      <div className="heading">
        <h2>{texts.topThree}</h2>
        <Link className="more-link" to="/leaderboard">
          {texts.toLeaderboard}
          <Icon name="next" />
        </Link>
      </div>
      <Ranks entries={loading.content.entries.slice(0, 3)} />
    </section>
  );
}
