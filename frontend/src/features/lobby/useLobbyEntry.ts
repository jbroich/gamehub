import { useState } from "react";
import { useNavigate } from "react-router";

import {
  findCurrentLobby,
  HubError,
  type Csrf,
  type LobbyDetails,
} from "../../api/hub";
import { useAction } from "../../login/useAction";

/** What the page of the lobby learns from the one before. */
export interface LobbyPageState {
  isNewLobby: boolean;
}

/**
 * Gets the player into a lobby and then opens it. Only the hub knows whether
 * they are in another one, so the question whether to leave that comes from its
 * refusal.
 *
 * @param sendEntry creates or joins the lobby
 * @param onJoined reload the lobby when joining from the lobby page itself
 * @param isPageReplaced whether Back skips the current page
 * @param isNewLobby whether the lobby starts with inviting others
 */
export function useLobbyEntry(
  sendEntry: (csrf: Csrf, mayLeaveCurrentLobby: boolean) => Promise<void>,
  {
    isPageReplaced = false,
    isNewLobby = false,
    onJoined,
  }: {
    isPageReplaced?: boolean;
    isNewLobby?: boolean;
    onJoined?: () => Promise<void>;
  } = {},
) {
  const { isRunning, error, run, clearError } = useAction();
  const [isAsking, setIsAsking] = useState(false);
  const [currentLobby, setCurrentLobby] = useState<LobbyDetails>();
  const navigate = useNavigate();

  async function enter({ mayLeaveCurrentLobby = false } = {}) {
    const hasWorked = await run(async (csrf) => {
      try {
        await sendEntry(csrf, mayLeaveCurrentLobby);
      } catch (caughtError) {
        const hasToAsk =
          caughtError instanceof HubError &&
          caughtError.code === "ALREADY_IN_LOBBY";
        // Many do not know anymore which lobby they are in. If the hub does
        // not say it now, the question has to do without.
        if (hasToAsk) {
          setCurrentLobby(await findCurrentLobby().catch(() => undefined));
        }
        setIsAsking(hasToAsk);
        throw caughtError;
      }
    });
    if (!hasWorked) return;
    if (onJoined) await onJoined();
    else {
      await navigate("/lobby", {
        replace: isPageReplaced,
        state: { isNewLobby } satisfies LobbyPageState,
      });
    }
  }

  function reset() {
    setIsAsking(false);
    clearError();
  }

  return {
    isRunning,
    /** Whether the player has to decide about the lobby they are in. */
    isAsking,
    /** The lobby in question, if it is known. */
    currentLobby,
    error: isAsking ? undefined : error,
    enter,
    reset,
  };
}

export type LobbyEntry = ReturnType<typeof useLobbyEntry>;
