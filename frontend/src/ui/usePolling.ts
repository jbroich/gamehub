import { useCallback, useEffect, useState } from "react";

const refreshIntervalMs = 10_000;

/**
 * Asks again every few seconds while somebody looks at the page. Only for
 * additions to a page: they keep the old content if the hub does not answer,
 * and the page itself says what is wrong.
 *
 * @param load has to be stable, like for `useLoading`
 * @returns nothing as content until the first answer
 */
export function usePolling<Content>(load: () => Promise<Content>) {
  const [content, setContent] = useState<Content>();

  const refresh = useCallback(
    () =>
      load().then(
        (newContent) => setContent(newContent),
        () => undefined,
      ),
    [load],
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

  return { content, refresh };
}
