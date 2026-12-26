import { useState } from "react";

const storageKey = "gamehub.favorites";

function readFavorites(): Set<string> {
  try {
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(storageKey) ?? "[]",
    );
    if (Array.isArray(saved))
      return new Set(
        saved.filter((slug): slug is string => typeof slug === "string"),
      );
  } catch {
    // Private browsing can block storage.
  }
  return new Set();
}

export function useFavorites() {
  const [favorites, setFavorites] = useState(readFavorites);
  function toggleFavorite(slug: string) {
    const nextFavorites = new Set(favorites);
    if (!nextFavorites.delete(slug)) nextFavorites.add(slug);
    setFavorites(nextFavorites);
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify([...nextFavorites]),
      );
    } catch {
      // The selection still works until the page closes.
    }
  }
  return { favorites, toggleFavorite };
}
