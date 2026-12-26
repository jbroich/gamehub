import { useState } from "react";
import { useNavigate } from "react-router";

import { HubError, type Csrf } from "../../api/hub";
import { useAction } from "../../login/useAction";

/**
 * Gets the player into a lobby and then opens it. Only the hub knows whether
 * they are in another one, so the question whether to leave that comes from its
 * refusal.
 *
 * @param sendEntry creates or joins the lobby
 * @param onJoined reload the lobby when joining from the lobby page itself
 * @param isPageReplaced whether Back skips the current page
 */
export function useLobbyEntry(
  sendEntry: (csrf: Csrf, mayLeaveCurrentLobby: boolean) => Promise<void>,
  {
    isPageReplaced = false,
    onJoined,
  }: { isPageReplaced?: boolean; onJoined?: () => Promise<void> } = {},
) {
  const { isRunning, error, run, clearError } = useAction();
  const [isAsking, setIsAsking] = useState(false);
  const navigate = useNavigate();

  async function enter({ mayLeaveCurrentLobby = false } = {}) {
    const hasWorked = await run(async (csrf) => {
      try {
        await sendEntry(csrf, mayLeaveCurrentLobby);
      } catch (caughtError) {
        setIsAsking(
          caughtError instanceof HubError &&
            caughtError.code === "ALREADY_IN_LOBBY",
        );
        throw caughtError;
      }
    });
    if (!hasWorked) return;
    if (onJoined) await onJoined();
    else await navigate("/lobby", { replace: isPageReplaced });
  }

  function reset() {
    setIsAsking(false);
    clearError();
  }

  return {
    isRunning,
    /** Whether the player has to decide about the lobby they are in. */
    isAsking,
    error: isAsking ? undefined : error,
    enter,
    reset,
  };
}

export type LobbyEntry = ReturnType<typeof useLobbyEntry>;
