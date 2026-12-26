import { useCallback, useEffect, useRef, useState } from "react";

import { HubError } from "../api/hub";
import { useLogin } from "../login/LoginProvider";

export type Loading<Content> =
  | { state: "LOADING" }
  | { state: "FAILED"; error: HubError }
  | {
      state: "LOADED";
      content: Content;
      /** Why the content may be outdated: loading it again did not work. */
      reloadError?: HubError;
    };

/**
 * Loads something when the page opens and whenever `loadContent` changes, so
 * it has to be stable: a function outside of the component, or `useCallback`.
 */
export function useLoading<Content>(loadContent: () => Promise<Content>) {
  const { refreshLogin } = useLogin();
  const [loading, setLoading] = useState<Loading<Content>>({
    state: "LOADING",
  });
  // Always the current one, without loading again whenever it changes.
  const latestRefreshLogin = useRef(refreshLogin);
  useEffect(() => {
    latestRefreshLogin.current = refreshLogin;
  });

  const load = useCallback(
    () =>
      loadContent().then(
        (content): Loading<Content> => ({ state: "LOADED", content }),
        (caughtError: unknown): Loading<Content> => {
          const error =
            caughtError instanceof HubError
              ? caughtError
              : new HubError("UNREACHABLE");
          // The page then offers to log in again.
          if (error.code === "UNAUTHENTICATED") {
            void latestRefreshLogin.current();
          }
          return { state: "FAILED", error };
        },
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

  /** Keeps the old content if there is no new one, and what was typed in it. */
  const reload = useCallback(async () => {
    const result = await load();
    setLoading((current) =>
      result.state === "FAILED" && current.state === "LOADED"
        ? { ...current, reloadError: result.error }
        : result,
    );
  }, [load]);

  return { loading, reload };
}
