import { useEffect, useEffectEvent, useState } from "react";

import { createGameEntry, type LobbyDetails } from "../../api/hub";
import { useAction } from "../../login/useAction";

/** The session the player can enter right now. */
function findOpenSessionId(lobby: LobbyDetails): string | undefined {
  const you = lobby.members.find((member) => member.you);
  const canEnter =
    lobby.session?.status === "RUNNING" &&
    you !== undefined &&
    you.participation !== "NONE";
  return canEnter ? lobby.session?.id : undefined;
}

/**
 * Leads the player into the game, automatically as soon as it is ready. Whoever
 * opens the lobby while the game is running came back from it on purpose, so
 * they have to click.
 *
 * @param leaveTo opens the game in the same tab, so no browser blocks it
 */
export function useGameEntry(
  lobby: LobbyDetails,
  leaveTo: (address: string) => void,
) {
  const { isRunning, error, run } = useAction();
  const openSessionId = findOpenSessionId(lobby);

  const enter = (sessionId: string) =>
    run(async (csrf) => {
      // Only fetched now, because it works once and only for a minute.
      leaveTo(await createGameEntry(csrf, sessionId));
    });

  // Returning from a running game must not schedule another automatic entry.
  const [knownSessionId, setKnownSessionId] = useState(openSessionId);
  const [countdown, setCountdown] = useState<number>();
  if (openSessionId !== knownSessionId) {
    setKnownSessionId(openSessionId);
    setCountdown(openSessionId ? 3 : undefined);
  }
  const enterAfterCountdown = useEffectEvent((sessionId: string) => {
    setCountdown(undefined);
    void enter(sessionId);
  });
  const isCounting = countdown !== undefined;
  useEffect(() => {
    if (!isCounting || !openSessionId) return;
    let remaining = 3;
    const timer = window.setInterval(() => {
      remaining -= 1;
      if (remaining >= 0) setCountdown(remaining);
      else {
        window.clearInterval(timer);
        enterAfterCountdown(openSessionId);
      }
    }, 750);
    return () => window.clearInterval(timer);
  }, [openSessionId, isCounting]);

  return {
    countdown,
    canEnter: openSessionId !== undefined && !isCounting,
    isEntering: isRunning,
    error,
    enter: () => {
      if (openSessionId && !isCounting) void enter(openSessionId);
    },
  };
}

export type GameEntry = ReturnType<typeof useGameEntry>;
