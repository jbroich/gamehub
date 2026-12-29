import { useState } from "react";

import type { SessionDetails } from "../../api/hub";

const storageKey = "gamehub.seen-result";

function readSeenResult(): string | undefined {
  try {
    return window.sessionStorage.getItem(storageKey) ?? undefined;
  } catch {
    // Some browsers block the storage. The result then comes back once more.
    return undefined;
  }
}

/** Whether the player is done with celebrating, also after a visit elsewhere. */
export function useSeenResult(session: SessionDetails | undefined) {
  const [seenSessionId, setSeenSessionId] = useState(readSeenResult);

  function remember(sessionId: string) {
    setSeenSessionId(sessionId);
    try {
      window.sessionStorage.setItem(storageKey, sessionId);
    } catch {
      // It still counts until the next visit of this page.
    }
  }

  return {
    isResultSeen: session !== undefined && session.id === seenSessionId,
    hideResult: () => {
      if (session) remember(session.id);
    },
    showResult: () => remember(""),
  };
}
