import { useRef, useState, type PointerEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { findCatalogGames, type CatalogGame } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { useLoginUrl } from "../../login/useLoginUrl";
import { GameImage } from "../../ui/GameImage";
import { Icon } from "../../ui/Icon";
import { EmptyMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { useCatalogLobby } from "./useCatalogLobby";
import { lobbyTexts } from "../lobby/texts";
import { PublicLobbies } from "../lobby/PublicLobbies";
import { InviteCodeForm } from "../lobby/InviteCodeForm";
import { Playroom } from "./Playroom";
import { Cartridges } from "./Cartridges";
import { catalogTexts } from "./texts";
import { useFavorites } from "./useFavorites";
import "./catalog.css";

export function CatalogPage() {
  const texts = useTexts(catalogTexts);
  const { login, generation } = useLogin();
  const loginUrl = useLoginUrl();
  const [refreshing, setRefreshing] = useState(false);
  const { loading, reload } = useLoading(findCatalogGames);
  const rollButton = useRef<HTMLButtonElement>(null);
  const { favorites, toggleFavorite } = useFavorites();
  const [params, setParams] = useSearchParams();
  const favoritesOnly = params.has("favorites");
  const lobby = useTexts(lobbyTexts);
  const { startLobby, isCreating, feedback } = useCatalogLobby();
  const [search, setSearch] = useState("");
  const [groupSize, setGroupSize] = useState("");
  const [choice, setChoice] = useState<CatalogGame>();
  const games = loading.state === "LOADED" ? loading.content : [];
  const query = search.trim().toLowerCase();
  const matches = games.filter(
    (game) =>
      (!favoritesOnly || favorites.has(game.slug)) &&
      game.name.toLowerCase().includes(query) &&
      (!groupSize ||
        (game.minPlayers <= Number(groupSize) &&
          game.maxPlayers >= Number(groupSize))),
  );
  const suggestion = choice && matches.includes(choice) ? choice : undefined;
  function roll() {
    const candidates =
      matches.length > 1
        ? matches.filter((game) => game !== suggestion)
        : matches;
    setChoice(candidates[Math.floor(Math.random() * candidates.length)]);
  }
  function reset() {
    if (favoritesOnly) void setParams({});
    setGroupSize("");
    setSearch("");
    setChoice(undefined);
  }
  return (
    <>
      <section className="sky">
        <Playroom />
        <div className="headline">
          {suggestion ? (
            <div className="pick">
              <Cartridges
                games={matches}
                selected={suggestion}
                choose={setChoice}
                close={() => {
                  setChoice(undefined);
                  rollButton.current?.focus();
                }}
              />
              <h2 aria-live="polite">
                <Link to={"/games/" + suggestion.slug}>{suggestion.name}</Link>
              </h2>
            </div>
          ) : (
            <>
              <p className="greet">
                {login.state === "LOGGED_IN"
                  ? texts.hello(login.profile.displayName)
                  : texts.welcome}
                <svg
                  aria-hidden="true"
                  width="22"
                  height="25"
                  viewBox="0 0 26 25"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                >
                  <path d="M5 11 8 3M11 15l9-8M15 21l8-2" />
                </svg>
              </p>
              <h2>
                {texts.question}{" "}
                <em>
                  {texts.highlight}
                  <svg aria-hidden="true" viewBox="0 0 144 17">
                    <path
                      fill="currentColor"
                      d="M2 12Q58 -7 138 6Q145 8 139 11Q69 6 6 16Q0 17 2 12"
                    />
                  </svg>
                </em>
              </h2>
            </>
          )}
          <div className="calls">
            {suggestion &&
              (login.state === "LOGGED_IN" ? (
                <button
                  type="button"
                  className="primary"
                  disabled={isCreating}
                  onClick={() => startLobby(suggestion.slug)}
                >
                  <Icon name="play" />
                  {lobby.create}
                </button>
              ) : (
                <Link
                  to={"/games/" + suggestion.slug}
                  className="button primary"
                >
                  {texts.open}
                </Link>
              ))}
            {!suggestion && login.state === "LOGGED_OUT" && (
              <a className="button primary" href={loginUrl}>
                <Icon name="play" />
                {texts.enter}
              </a>
            )}
            {games.length > 0 && (
              <button
                type="button"
                ref={rollButton}
                className={
                  suggestion || login.state === "LOGGED_OUT"
                    ? "roll"
                    : "primary"
                }

                disabled={!matches.length}
                onClick={roll}
              >
                <Icon name="dice" />
                {suggestion ? texts.again : texts.random}
              </button>
            )}
            {!suggestion && login.state === "LOGGED_IN" && (
              <InviteCodeForm key={generation} />
            )}
          </div>
        </div>
      </section>
      {feedback}
      {login.state === "LOGGED_IN" && <PublicLobbies key={generation} />}
      <div className="catalog-tools">
        <h1>{favoritesOnly ? texts.favorites : texts.back}</h1>
        {loading.state === "LOADED" && !games.length && (
          <>
            <p>{texts.empty}</p>
            <button
              type="button"
              className="refresh"
              aria-busy={refreshing}
              disabled={refreshing}
              onClick={async () => {
                setRefreshing(true);
                try {
                  await reload();
                } finally {
                  setRefreshing(false);
                }
              }}
            >
              <Icon name="spin" />
              {refreshing ? texts.refreshing : texts.refresh}
            </button>
          </>
        )}
        {games.length > 0 && (
          <>
            <span className="count" aria-live="polite">
              {matches.length}
            </span>
            <div className="filters">
              <label>
                <Icon name="search" />
                <input
                  type="search"
                  aria-label={texts.search}
                  placeholder={texts.search}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <label>
                <Icon name="people" />
                <input
                  type="number"
                  min="1"
                  inputMode="numeric"
                  list="group-sizes"
                  aria-label={texts.group}
                  placeholder={texts.group}
                  value={groupSize}
                  onChange={(event) => setGroupSize(event.target.value)}
                />
              </label>
            </div>
            <datalist id="group-sizes">
              {Array.from({ length: 8 }, (_, index) => (
                <option key={index} value={index + 1} />
              ))}
            </datalist>
          </>
        )}
      </div>
      <LoadedContent loading={loading} reload={reload}>
        {() =>
          !games.length ? null : !matches.length ? (
            <EmptyMessage>
              <p>
                {favoritesOnly &&
                !games.some((game) => favorites.has(game.slug))
                  ? texts.noFavorites
                  : texts.noMatches}
              </p>
              <button type="button" onClick={reset}>
                {texts.reset}
              </button>
            </EmptyMessage>
          ) : (
            <ul className="tiles catalog">
              {matches.map((game) => (
                <GameTile
                  key={game.slug}
                  game={game}
                  favorite={favorites.has(game.slug)}
                  toggleFavorite={toggleFavorite}
                  startLobby={
                    login.state === "LOGGED_IN" ? startLobby : undefined
                  }
                  isCreating={isCreating}
                />
              ))}
            </ul>
          )
        }
      </LoadedContent>
    </>
  );
}

function tiltCard(event: PointerEvent<HTMLLIElement>) {
  if (event.pointerType !== "mouse") return;
  const card = event.currentTarget;
  const bounds = card.getBoundingClientRect();
  card.style.setProperty(
    "--tilt-x",
    `${(0.5 - (event.clientY - bounds.top) / bounds.height) * 10}deg`,
  );
  card.style.setProperty(
    "--tilt-y",
    `${((event.clientX - bounds.left) / bounds.width - 0.5) * 10}deg`,
  );
}

function GameTile({
  game,
  favorite,
  toggleFavorite,
  startLobby,
  isCreating,
}: {
  startLobby: ((slug: string) => void) | undefined;
  isCreating: boolean;
  game: CatalogGame;
  favorite: boolean;
  toggleFavorite: (slug: string) => void;
}) {
  const texts = useTexts(catalogTexts);
  return (
    <li
      onPointerMove={tiltCard}
      onPointerLeave={(event) => {
        event.currentTarget.style.removeProperty("--tilt-x");
        event.currentTarget.style.removeProperty("--tilt-y");
      }}
    >
      <Link className="tile" to={`/games/${game.slug}`}>
        <GameImage slug={game.slug} name={game.name} hasImage={game.hasImage} />
        <div className="tile-info">
          <h2>{game.name}</h2>
          <p className="muted">
            <Icon name="people" />
            {texts.players(game.minPlayers, game.maxPlayers)}
            {game.developerName && ` · ${texts.by(game.developerName)}`}
          </p>
        </div>
      </Link>
      <button
        type="button"
        className="favorite"
        aria-label={texts.favorite(game.name)}
        aria-pressed={favorite}
        onClick={() => toggleFavorite(game.slug)}
      >
        <Icon name="heart" />
      </button>
      {startLobby && (
        <button
          className="quick-play"
          type="button"
          aria-label={texts.createFor(game.name)}
          title={texts.createFor(game.name)}
          disabled={isCreating}
          onClick={() => startLobby(game.slug)}
        >
          <Icon name="play" />
        </button>
      )}
    </li>
  );
}
