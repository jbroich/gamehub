import { useEffect, useRef } from "react";
import { Link } from "react-router";

import type { CatalogGame, PublicLobby } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { Icon } from "../../ui/Icon";
import { GameFilterFields } from "../catalog/GameFilterFields";
import { GamePicker } from "../catalog/GamePicker";
import { catalogTexts } from "../catalog/texts";
import { pickRandomGame, type GameFilter } from "../catalog/useGameFilter";
import { OpenLobbyButton } from "../lobby/OpenLobbyButton";
import { PublicLobbyList } from "../lobby/PublicLobbies";
import { SpotPanel } from "./SpotPanel";
import { arcadeTexts } from "./texts";

/** Finds one game out of however many there are. The monitor shows it large. */
export function GameConsole({
  games,
  filter,
  favoritesOnly,
  onFavoritesOnlyChange,
  chosenGame,
  onChoose,
  lobbies,
  refreshLobbies,
  onClose,
}: {
  games: CatalogGame[];
  filter: GameFilter;
  favoritesOnly: boolean;
  onFavoritesOnlyChange: (favoritesOnly: boolean) => void;
  chosenGame: CatalogGame | undefined;
  onChoose: (slug: string) => void;
  lobbies: PublicLobby[];
  refreshLobbies: () => Promise<void>;
  /** Nothing if it is always there. */
  onClose: (() => void) | undefined;
}) {
  const texts = useTexts(arcadeTexts);
  const catalog = useTexts(catalogTexts);
  const results = useRef<HTMLDivElement>(null);
  const { matches, resetFilter } = filter;
  const chosenSlug = chosenGame?.slug;

  // It may have been chosen on the monitor.
  useEffect(() => {
    const list = results.current;
    const row = list?.querySelector(":checked")?.closest("label");
    if (!list || !row) return;
    const { top, bottom } = row.getBoundingClientRect();
    const area = list.getBoundingClientRect();
    if (top < area.top) list.scrollTop -= area.top - top;
    else if (bottom > area.bottom) list.scrollTop += bottom - area.bottom;
  }, [chosenSlug]);

  return (
    <SpotPanel title={texts.chooseGame} onClose={onClose}>
      {games.length === 0 ? (
        <p className="muted">{texts.noGames}</p>
      ) : (
        <>
          <GameFilterFields filter={filter} />
          <div className="console-tools">
            <button
              type="button"
              className="plain"
              aria-pressed={favoritesOnly}
              onClick={() => onFavoritesOnlyChange(!favoritesOnly)}
            >
              <Icon name="heart" />
              <span>{catalog.favorites}</span>
            </button>
            <button
              type="button"
              className="plain"
              disabled={matches.length === 0}
              onClick={() => {
                const game = pickRandomGame(matches);
                if (game) onChoose(game.slug);
              }}
            >
              <Icon name="dice" />
              <span>{catalog.random}</span>
            </button>
          </div>
          <div className="console-games" ref={results}>
            {matches.length > 0 ? (
              <GamePicker
                label={texts.games}
                games={matches}
                chosenSlug={chosenSlug ?? ""}
                onChoose={onChoose}
              />
            ) : (
              <>
                <p role="status">{catalog.noMatches}</p>
                <button
                  type="button"
                  onClick={() => {
                    resetFilter();
                    onFavoritesOnlyChange(false);
                  }}
                >
                  {catalog.reset}
                </button>
              </>
            )}
          </div>
          {chosenGame && (
            <div className="console-choice">
              <h3 aria-live="polite">{chosenGame.name}</h3>
              <Link to={`/games/${chosenGame.slug}`}>{texts.details}</Link>
              <OpenLobbyButton key={chosenGame.slug} game={chosenGame} />
              <PublicLobbyList
                lobbies={lobbies.filter(({ game }) => game.slug === chosenSlug)}
                refresh={refreshLobbies}
              />
            </div>
          )}
        </>
      )}
    </SpotPanel>
  );
}
