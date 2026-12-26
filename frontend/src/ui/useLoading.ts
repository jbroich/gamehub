import { useCallback, useEffect, useState } from "react";

import { HubError } from "../api/hub";

export type Loading<Content> =
  | { state: "LOADING" }
  | { state: "FAILED"; error: HubError }
  | { state: "LOADED"; content: Content };

/**
 * Loads something when the page opens and whenever `loadContent` changes, so
 * it has to be stable: a function outside of the component, or `useCallback`.
 */
export function useLoading<Content>(loadContent: () => Promise<Content>) {
  const [loading, setLoading] = useState<Loading<Content>>({
    state: "LOADING",
  });

  const load = useCallback(
    () =>
      loadContent().then(
        (content): Loading<Content> => ({ state: "LOADED", content }),
        (error: unknown): Loading<Content> => ({
          state: "FAILED",
          error:
            error instanceof HubError ? error : new HubError("UNREACHABLE"),
        }),
      ),
    [loadContent],
  );

  useEffect(() => {
    let isOutdated = false;
    void load().then((result) => {
      // The answer may arrive after another page was opened.
      if (!isOutdated) setLoading(result);
    });
    return () => {
      isOutdated = true;
    };
  }, [load]);

  /** Keeps showing the old content until the new one has arrived. */
  const reload = useCallback(async () => {
    setLoading(await load());
  }, [load]);

  return { loading, reload };
}
