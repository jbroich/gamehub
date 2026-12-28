import { useTexts } from "../../i18n/language";
import { ErrorMessage } from "../../ui/states";
import { SwitchConfirmation } from "./SwitchConfirmation";
import { lobbyTexts } from "./texts";
import type { LobbyEntry } from "./useLobbyEntry";

function openDialog(dialog: HTMLDialogElement | null) {
  if (dialog && !dialog.open) dialog.showModal();
}

/** Only appears if a single click was not enough to get into the lobby. */
export function LobbyEntryDialog({
  title,
  lobbyEntry,
}: {
  title: string;
  lobbyEntry: LobbyEntry;
}) {
  const texts = useTexts(lobbyTexts);
  const { isRunning, isAsking, error, reset } = lobbyEntry;
  if (!isAsking && !error) return null;
  return (
    <dialog
      className="invite-dialog"
      ref={openDialog}
      aria-labelledby="entry-title"
      onCancel={(event) => {
        if (isRunning) event.preventDefault();
      }}
      onClose={reset}
    >
      <h2 id="entry-title">{title}</h2>
      {isAsking ? (
        <SwitchConfirmation lobbyEntry={lobbyEntry} onCancel={reset} />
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
}
