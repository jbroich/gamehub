import { useState } from "react";
import { useNavigate } from "react-router";

import {
  findCurrentLobby,
  HubError,
  type Csrf,
  type LobbyDetails,
} from "../../api/hub";
import { useAction } from "../../login/useAction";

/**
 * What the player would leave. The page itself may not know, for example if they
 * are playing on another device. Not knowing it must not keep anybody from
 * switching.
 */
async function findLobbyToLeave(): Promise<LobbyDetails | undefined> {
  try {
    return await findCurrentLobby();
  } catch {
    return undefined;
  }
}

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
  const [lobbyToLeave, setLobbyToLeave] = useState<LobbyDetails>();
  const navigate = useNavigate();

  async function enter({ mayLeaveCurrentLobby = false } = {}) {
    const hasWorked = await run(async (csrf) => {
      try {
        await sendEntry(csrf, mayLeaveCurrentLobby);
      } catch (caughtError) {
        const isInAnotherLobby =
          caughtError instanceof HubError &&
          caughtError.code === "ALREADY_IN_LOBBY";
        setLobbyToLeave(
          isInAnotherLobby ? await findLobbyToLeave() : undefined,
        );
        setIsAsking(isInAnotherLobby);
        throw caughtError;
      }
    });
    if (!hasWorked) return;
    if (onJoined) await onJoined();
    else await navigate("/lobby", { replace: isPageReplaced });
  }

  function reset() {
    setIsAsking(false);
    setLobbyToLeave(undefined);
    clearError();
  }

  return {
    isRunning,
    /** Whether the player has to decide about the lobby they are in. */
    isAsking,
    /** Only while asking, and only if the hub could tell. */
    lobbyToLeave,
    error: isAsking ? undefined : error,
    enter,
    reset,
  };
}

export type LobbyEntry = ReturnType<typeof useLobbyEntry>;
