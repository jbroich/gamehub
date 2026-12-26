import { useTexts } from "../../i18n/language";
import { Confirmation } from "../../ui/Confirmation";
import { lobbyTexts } from "./texts";
import type { LobbyEntry } from "./useLobbyEntry";

/** Asks before the player gives up the lobby they are in. */
export function SwitchConfirmation({
  lobbyEntry,
  onCancel,
}: {
  lobbyEntry: LobbyEntry;
  onCancel: () => void;
}) {
  const texts = useTexts(lobbyTexts);
  return (
    <Confirmation
      confirmLabel={texts.switchLobby}
      cancelLabel={texts.stay}
      isRunning={lobbyEntry.isRunning}
      onConfirm={() => void lobbyEntry.enter({ mayLeaveCurrentLobby: true })}
      onCancel={onCancel}
    >
      {texts.switchQuestion}
    </Confirmation>
  );
}
