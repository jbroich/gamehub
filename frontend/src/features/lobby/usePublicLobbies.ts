import { useCallback, useEffect, useState } from "react";

import { findPublicLobbies, type PublicLobby } from "../../api/hub";

const refreshIntervalMs = 10_000;

/**
 * Asks again every few seconds while somebody looks at the page. Keeps the old
 * ones if the hub does not answer: the page has other content, which says so.
 */
export function usePublicLobbies() {
  const [lobbies, setLobbies] = useState<PublicLobby[]>([]);

  const refresh = useCallback(
    () => findPublicLobbies().then(setLobbies, () => undefined),
    [],
  );

  useEffect(() => {
    function refreshIfVisible() {
      if (!document.hidden) void refresh();
    }
    refreshIfVisible();
    const timer = window.setInterval(refreshIfVisible, refreshIntervalMs);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [refresh]);

  return { lobbies, refresh };
}
