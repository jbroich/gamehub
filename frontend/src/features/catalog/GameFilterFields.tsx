import { useTexts } from "../../i18n/language";
import { catalogTexts } from "./texts";
import type { GameFilter } from "./useGameFilter";

export function GameFilterFields({
  filter,
  autoFocus = false,
}: {
  filter: GameFilter;
  autoFocus?: boolean;
}) {
  const texts = useTexts(catalogTexts);
  return (
    <div className="shelf-filters">
      <input
        type="search"
        autoFocus={autoFocus}
        aria-label={texts.search}
        placeholder={texts.search}
        value={filter.search}
        onChange={(event) => filter.setSearch(event.target.value)}
      />
      <input
        type="number"
        min="1"
        inputMode="numeric"
        aria-label={texts.group}
        placeholder={texts.group}
        value={filter.groupSize}
        onChange={(event) => filter.setGroupSize(event.target.value)}
      />
    </div>
  );
}
