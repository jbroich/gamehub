import { useRef } from "react";
import { Link } from "react-router";
import type { CatalogGame } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { GameImage } from "../../ui/GameImage";
import { Icon } from "../../ui/Icon";
import { catalogTexts } from "./texts";

export function Cartridges({
  games,
  selected,
  choose,
  close,
}: {
  games: CatalogGame[];
  selected: CatalogGame;
  choose: (game: CatalogGame) => void;
  close: () => void;
}) {
  const texts = useTexts(catalogTexts);
  const startX = useRef<number>(0);
  const swiped = useRef(false);
  const index = games.indexOf(selected);
  const previous = games.at(index - 1);
  const next = games[(index + 1) % games.length];

  return (
    <div
      className="shelf"
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
        else if (event.key === "ArrowLeft" && previous) choose(previous);
        else if (event.key === "ArrowRight" && next) choose(next);
        else return;
        event.preventDefault();
      }}
    >
      <button
        type="button"
        className="close-shelf"
        aria-label={texts.close}
        onClick={close}
      >
        ×
      </button>
      {games.length > 1 && previous && next && (
        <>
          <button
            type="button"
            className="previous"
            aria-label={texts.previous}
            onClick={() => choose(previous)}
          >
            <Icon name="arrow" />
          </button>
          <button
            type="button"
            className="next"
            aria-label={texts.next}
            onClick={() => choose(next)}
          >
            <Icon name="arrow" />
          </button>
        </>
      )}
      <Link
        to={`/games/${selected.slug}`}
        className="cartridge-link"
        aria-label={selected.name}
        onPointerDown={(event) => {
          if (!event.isPrimary) return;
          startX.current = event.clientX;
          swiped.current = false;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={(event) => {
          if (!event.isPrimary) return;
          const movement = event.clientX - startX.current;
          const neighbor = movement > 0 ? previous : next;
          if (neighbor && Math.abs(movement) > 35) {
            swiped.current = true;
            choose(neighbor);
          }
        }}
        onDragStart={(event) => event.preventDefault()}
        onClick={(event) => {
          if (swiped.current && event.detail > 0) event.preventDefault();
        }}
      >
        <div key={selected.slug} className="cartridge">
          <div className="cartridge-label">
            <Icon name="pad" />
            GameHub
            <span>
              {index + 1} / {games.length}
            </span>
          </div>
          <GameImage
            slug={selected.slug}
            name={selected.name}
            hasImage={selected.hasImage}
          />
          <div className="contacts" />
        </div>
      </Link>
    </div>
  );
}
