import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { findCatalogGames, type CatalogGame } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { GameImage } from "../../ui/GameImage";
import { Icon } from "../../ui/Icon";
import { EmptyMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { OpenLobbyButton } from "../lobby/OpenLobbyButton";
import { PublicLobbies } from "../lobby/PublicLobbies";
import "./catalog.css";
import { HomeHero } from "./HomeHero";
import { catalogTexts } from "./texts";
import { useFavorites } from "./useFavorites";

export function CatalogPage() {
  const { login, generation } = useLogin();
  return (
    <>
      <HomeHero />
      {login.state === "LOGGED_IN" && <PublicLobbies key={generation} />}
      <Shelf />
    </>
  );
}

/** All games, or those that fit the group and the mood. */
function Shelf() {
  const { loading, reload } = useLoading(findCatalogGames);
  const games = loading.state === "LOADED" ? loading.content : [];
  const texts = useTexts(catalogTexts);
  const navigate = useNavigate();
  const { favorites, toggleFavorite } = useFavorites();
  const [params, setParams] = useSearchParams();
  const favoritesOnly = params.has("favorites");
  const [isSearching, setIsSearching] = useState(false);
  const [search, setSearch] = useState("");
  const [groupSize, setGroupSize] = useState("");
  const query = search.trim().toLowerCase();
  const matches = games.filter(
    (game) =>
      (!favoritesOnly || favorites.has(game.slug)) &&
      game.name.toLowerCase().includes(query) &&
      (!groupSize ||
        (game.minPlayers <= Number(groupSize) &&
          game.maxPlayers >= Number(groupSize))),
  );

  function openRandomGame() {
    const game = matches[Math.floor(Math.random() * matches.length)];
    if (game) void navigate(`/games/${game.slug}`);
  }

  function showAll() {
    if (favoritesOnly) void setParams({}, { replace: true });
    setSearch("");
    setGroupSize("");
  }

  return (
    <section>
      <div className="heading shelf-heading">
        <h2>
          <i aria-hidden="true" />
          {favoritesOnly ? texts.favorites : texts.allGames}
        </h2>
        {games.length > 0 && (
          <div className="shelf-tools">
            <button
              type="button"
              className="plain"
              aria-expanded={isSearching}
              onClick={() => {
                setIsSearching(!isSearching);
                if (isSearching) {
                  setSearch("");
                  setGroupSize("");
                }
              }}
            >
              <Icon name="search" />
              {texts.find}
            </button>
            <button
              type="button"
              className="plain"
              aria-pressed={favoritesOnly}
              onClick={() =>
                void setParams(favoritesOnly ? {} : { favorites: "" }, {
                  replace: true,
                })
              }
            >
              <Icon name="heart" />
              {texts.favorites}
            </button>
            <button
              type="button"
              className="plain"
              disabled={matches.length === 0}
              onClick={openRandomGame}
            >
              <Icon name="dice" />
              {texts.random}
            </button>
          </div>
        )}
      </div>
      {isSearching && (
        <div className="shelf-filters">
          <input
            type="search"
            autoFocus
            aria-label={texts.search}
            placeholder={texts.search}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <input
            type="number"
            min="1"
            inputMode="numeric"
            aria-label={texts.group}
            placeholder={texts.group}
            value={groupSize}
            onChange={(event) => setGroupSize(event.target.value)}
          />
        </div>
      )}
      <LoadedContent loading={loading} reload={reload}>
        {() => {
          if (games.length === 0) return <EmptyShelf reload={reload} />;
          if (matches.length === 0) {
            return (
              <EmptyMessage>
                <p role="status">
                  {favoritesOnly &&
                  !games.some(({ slug }) => favorites.has(slug))
                    ? texts.noFavorites
                    : texts.noMatches}
                </p>
                <button type="button" onClick={showAll}>
                  {texts.reset}
                </button>
              </EmptyMessage>
            );
          }
          return (
            <ul className="catalog">
              {matches.map((game) => (
                <GameTile
                  key={game.slug}
                  game={game}
                  isFavorite={favorites.has(game.slug)}
                  onToggleFavorite={() => toggleFavorite(game.slug)}
                />
              ))}
            </ul>
          );
        }}
      </LoadedContent>
    </section>
  );
}

function EmptyShelf({ reload }: { reload: () => Promise<void> }) {
  const texts = useTexts(catalogTexts);
  const [isRefreshing, setIsRefreshing] = useState(false);

  async function refresh() {
    setIsRefreshing(true);
    await reload();
    setIsRefreshing(false);
  }

  return (
    <EmptyMessage>
      <p>{texts.empty}</p>
      <button
        type="button"
        aria-busy={isRefreshing}
        disabled={isRefreshing}
        onClick={() => void refresh()}
      >
        {isRefreshing ? texts.refreshing : texts.refresh}
      </button>
    </EmptyMessage>
  );
}

function GameTile({
  game,
  isFavorite,
  onToggleFavorite,
}: {
  game: CatalogGame;
  isFavorite: boolean;
  onToggleFavorite: () => void;
}) {
  const texts = useTexts(catalogTexts);
  const { login } = useLogin();
  return (
    <li>
      <Link className="tile" to={`/games/${game.slug}`}>
        <GameImage slug={game.slug} name={game.name} hasImage={game.hasImage} />
        <div className="tile-caption">
          <h3>
            {game.name}
            <Icon name="next" />
          </h3>
          <p className="muted">
            <Icon name="people" />{" "}
            {texts.players(game.minPlayers, game.maxPlayers)}
            {game.developerName && ` · ${texts.by(game.developerName)}`}
          </p>
        </div>
      </Link>
      <button
        type="button"
        className="favorite"
        aria-label={texts.favorite(game.name)}
        aria-pressed={isFavorite}
        onClick={onToggleFavorite}
      >
        <Icon name="heart" />
      </button>
      {login.state === "LOGGED_IN" && <OpenLobbyButton game={game} />}
    </li>
  );
}
