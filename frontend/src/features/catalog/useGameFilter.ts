import { useMemo, useState } from "react";

import type { CatalogGame } from "../../api/hub";

/** Finds games by their name and by how many want to play. */
export function useGameFilter(
  games: readonly CatalogGame[],
  /** Only these games, or all of them. */
  favorites: ReadonlySet<string> | undefined,
) {
  const [search, setSearch] = useState("");
  const [groupSize, setGroupSize] = useState("");
  const matches = useMemo(() => {
    const query = search.trim().toLowerCase();
    const playerCount = Number(groupSize);
    return games.filter(
      ({ slug, name, minPlayers, maxPlayers }) =>
        (!favorites || favorites.has(slug)) &&
        name.toLowerCase().includes(query) &&
        (!groupSize ||
          (minPlayers <= playerCount && maxPlayers >= playerCount)),
    );
  }, [games, favorites, search, groupSize]);

  function resetFilter() {
    setSearch("");
    setGroupSize("");
  }

  return { search, setSearch, groupSize, setGroupSize, matches, resetFilter };
}

export type GameFilter = ReturnType<typeof useGameFilter>;

export const pickRandomGame = (
  games: readonly CatalogGame[],
): CatalogGame | undefined => games[Math.floor(Math.random() * games.length)];
