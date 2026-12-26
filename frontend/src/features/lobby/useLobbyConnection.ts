import { useEffect, useRef, useState } from "react";

import type { LobbyDetails } from "../../api/hub";
import { useLogin } from "../../login/LoginProvider";
import { LobbyConnection, type LobbyEnding } from "./LobbyConnection";

export type LobbyView =
  /** Up to date, apart from interruptions that are too short to mention. */
  | { state: "LIVE"; lobby: LobbyDetails }
  /** The connection is lost, so the lobby may be outdated. */
  | { state: "INTERRUPTED"; lobby: LobbyDetails }
  | { state: "ENDED"; ending: LobbyEnding };

/** Keeps a lobby up to date as long as the page is open. */
export function useLobbyConnection(loadedLobby: LobbyDetails): LobbyView {
  const { refreshLogin } = useLogin();
  const [view, setView] = useState<LobbyView>({
    state: "LIVE",
    lobby: loadedLobby,
  });
  // Always the current one, without connecting again whenever it changes.
  const latestRefreshLogin = useRef(refreshLogin);
  useEffect(() => {
    latestRefreshLogin.current = refreshLogin;
  });

  const lobbyId = loadedLobby.id;
  useEffect(() => {
    const connection = new LobbyConnection(lobbyId, {
      handleLobby: (lobby) => setView({ state: "LIVE", lobby }),
      handleInterruption: () =>
        setView((current) =>
          current.state === "LIVE"
            ? { state: "INTERRUPTED", lobby: current.lobby }
            : current,
        ),
      handleEnding: (ending) => setView({ state: "ENDED", ending }),
      handleLoginEnded: () => void latestRefreshLogin.current(),
    });
    connection.start();
    return () => connection.stop();
  }, [lobbyId]);

  return view;
}
