import { useEffect, useState } from "react";

import { findLooks, type Look } from "../../api/hub";

/**
 * How these players look, by their user ID. Empty until the hub answers, and if
 * it does not: nobody should miss a game because of a frame.
 */
export function useLooks(userIds: string[]): Record<string, Look> {
  const [looks, setLooks] = useState<Record<string, Look>>({});
  // The same players in another order need no new answer.
  const players = [...userIds].sort().join(",");

  useEffect(() => {
    if (!players) return;
    let isOutdated = false;
    findLooks(players.split(",")).then(
      (playerLooks) => {
        if (isOutdated) return;
        setLooks(
          Object.fromEntries(
            playerLooks.map(({ userId, look }) => [userId, look]),
          ),
        );
      },
      () => undefined,
    );
    return () => {
      isOutdated = true;
    };
  }, [players]);

  return looks;
}
