import { Dialog } from "../../ui/Dialog";
import { ErrorMessage } from "../../ui/states";
import { SwitchConfirmation } from "./SwitchConfirmation";
import type { LobbyEntry } from "./useLobbyEntry";

/** Only appears if a single click was not enough to get into the lobby. */
export function LobbyEntryDialog({
  title,
  lobbyEntry,
}: {
  title: string;
  lobbyEntry: LobbyEntry;
}) {
  const { isRunning, isAsking, error, reset } = lobbyEntry;
  if (!isAsking && !error) return null;
  return (
    <Dialog title={title} isLocked={isRunning} onClose={reset}>
      {isAsking ? (
        <SwitchConfirmation lobbyEntry={lobbyEntry} onCancel={reset} />
      ) : (
        error && <ErrorMessage error={error} />
      )}
    </Dialog>
  );
}
