import { useRef, useState, type PointerEvent } from "react";
import { Link } from "react-router";
import { findCatalogGames, type CatalogGame } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { useLoginUrl } from "../../login/useLoginUrl";
import { GameImage } from "../../ui/GameImage";
import { Icon } from "../../ui/Icon";
import { EmptyMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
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
  const [favoritesOnly, setFavoritesOnly] = useState(false);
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
    setFavoritesOnly(false);
    setGroupSize("");
    setSearch("");
    setChoice(undefined);
  }
  return (
    <>
      <section className={games.length ? "hero" : "hero landing"}>
        <Playroom>
          {suggestion && (
            <Cartridges
              games={matches}
              selected={suggestion}
              choose={setChoice}
              close={() => {
                setChoice(undefined);
                rollButton.current?.focus();
              }}
            />
          )}
        </Playroom>
        <div className="hero-content">
          {suggestion ? (
            <div aria-live="polite" className="selection">
              <p className="hello">
                {texts.players(suggestion.minPlayers, suggestion.maxPlayers)}
              </p>
              <p className="question">{suggestion.name}</p>
              <Link className="suggestion" to={`/games/${suggestion.slug}`}>
                <Icon name="play" />
                {texts.open}
                <Icon name="arrow" />
              </Link>
            </div>
          ) : (
            <>
              <p className="hello">
                {login.state === "LOGGED_IN"
                  ? texts.hello(login.profile.displayName)
                  : texts.welcome}
              </p>
              <p className="question">
                {texts.question} <strong>{texts.highlight}</strong>
              </p>
              <p className="introduction">{texts.introduction}</p>
            </>
          )}
          <div className="hero-actions">
            {login.state === "LOGGED_OUT" && !suggestion && (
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
                  login.state === "LOGGED_OUT" && !suggestion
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
            {login.state === "LOGGED_IN" && !suggestion && (
              <InviteCodeForm key={generation} />
            )}
          </div>
        </div>
      </section>
      <div className="catalog-tools">
        <h1>
          <Icon name="grid" />
          {texts.title}
        </h1>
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
              <button
                type="button"
                aria-pressed={favoritesOnly}
                aria-label={texts.favorites}
                title={texts.favorites}
                onClick={() => setFavoritesOnly(!favoritesOnly)}
              >
                <Icon name="star" />
                <span>{texts.favorites}</span>
              </button>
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
                  aria-label={texts.group}
                  placeholder={texts.group}
                  value={groupSize}
                  onChange={(event) => setGroupSize(event.target.value)}
                />
              </label>
            </div>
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
}: {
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
          <span className="play">
            <Icon name="play" />
          </span>
        </div>
      </Link>
      <button
        type="button"
        className="favorite"
        aria-label={texts.favorite(game.name)}
        aria-pressed={favorite}
        onClick={() => toggleFavorite(game.slug)}
      >
        <Icon name="star" />
      </button>
    </li>
  );
}
