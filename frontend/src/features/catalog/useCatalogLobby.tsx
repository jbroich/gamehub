import { useRef } from "react";
import { createLobby } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { ErrorMessage } from "../../ui/states";
import { SwitchConfirmation } from "../lobby/SwitchConfirmation";
import { useLobbyEntry } from "../lobby/useLobbyEntry";
import { lobbyTexts } from "../lobby/texts";
import { catalogTexts } from "./texts";

function openDialog(dialog: HTMLDialogElement | null) {
  if (dialog && !dialog.open) dialog.showModal();
}

/** One pending request for the entire catalog. Keep the requested game even
 * if a different suggestion is shown while the server is responding. */
export function useCatalogLobby() {
  const gameSlug = useRef("");
  const texts = useTexts(catalogTexts);
  const lobby = useTexts(lobbyTexts);
  const entry = useLobbyEntry((csrf, mayLeave) =>
    createLobby(csrf, gameSlug.current, mayLeave),
  );
  const { isRunning, isAsking, error, reset } = entry;
  function startLobby(slug: string) {
    if (isRunning || isAsking) return;
    gameSlug.current = slug;
    void entry.enter();
  }
  const feedback = (isAsking || error) && (
    <dialog
      className="invite-dialog"
      ref={openDialog}
      aria-labelledby="create-title"
      onCancel={(event) => {
        if (isRunning) event.preventDefault();
      }}
      onClose={reset}
    >
      <h2 id="create-title">{lobby.create}</h2>
      {isAsking ? (
        <SwitchConfirmation lobbyEntry={entry} onCancel={reset} />
      ) : (
        error && (
          <>
            <ErrorMessage error={error} />
            <button type="button" onClick={reset}>
              {texts.close}
            </button>
          </>
        )
      )}
    </dialog>
  );
  return { startLobby, isCreating: isRunning || isAsking, feedback };
}
