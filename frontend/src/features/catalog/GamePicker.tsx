import { useId } from "react";

import type { CatalogGame } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { GameImage } from "../../ui/GameImage";
import { Icon } from "../../ui/Icon";
import "./picker.css";
import { catalogTexts } from "./texts";

/** Exactly one game out of all of them. */
export function GamePicker({
  label,
  games,
  chosenSlug,
  describedBy,
  onChoose,
}: {
  label: string;
  games: CatalogGame[];
  chosenSlug: string;
  describedBy?: string;
  onChoose: (slug: string) => void;
}) {
  const texts = useTexts(catalogTexts);
  const groupName = useId();
  return (
    <fieldset className="game-picker" aria-describedby={describedBy}>
      <legend>{label}</legend>
      <div className="picked-games">
        {games.map(({ slug, name, hasImage, minPlayers, maxPlayers }) => (
          <label key={slug}>
            <input
              type="radio"
              name={groupName}
              value={slug}
              checked={slug === chosenSlug}
              onChange={() => onChoose(slug)}
            />
            <GameImage slug={slug} name={name} hasImage={hasImage} />
            <span>
              <b>{name}</b>{" "}
              <span className="muted">
                {texts.players(minPlayers, maxPlayers)}
              </span>
            </span>
            <Icon name="check" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
