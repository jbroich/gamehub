import { useRef } from "react";
import { createLobby } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { LobbyEntryDialog } from "../lobby/LobbyEntryDialog";
import { useLobbyEntry } from "../lobby/useLobbyEntry";
import { lobbyTexts } from "../lobby/texts";

/** One pending request for the entire catalog. Keep the requested game even
 * if a different suggestion is shown while the server is responding. */
export function useCatalogLobby() {
  const gameSlug = useRef("");
  const privateLobby = useRef(false);
  const lobby = useTexts(lobbyTexts);
  const entry = useLobbyEntry((csrf, mayLeave) =>
    createLobby(csrf, gameSlug.current, mayLeave, privateLobby.current),
  );
  const { isRunning, isAsking } = entry;
  function startLobby(slug: string, isPrivate = false) {
    if (isRunning || isAsking) return;
    gameSlug.current = slug;
    privateLobby.current = isPrivate;
    void entry.enter();
  }
  const feedback = <LobbyEntryDialog title={lobby.create} lobbyEntry={entry} />;
  return { startLobby, isCreating: isRunning || isAsking, feedback };
}
