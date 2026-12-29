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
  const { lobbyToLeave } = lobbyEntry;

  function describeQuestion(): string {
    if (lobbyToLeave?.status !== "IN_GAME") return texts.switchQuestion;
    // The hub ends the game together with the lobby.
    return lobbyToLeave.members.some((member) => !member.you)
      ? texts.switchQuestionInGame
      : texts.switchQuestionAsLastInGame;
  }

  return (
    <Confirmation
      confirmLabel={texts.switchLobby}
      cancelLabel={texts.stay}
      isRunning={lobbyEntry.isRunning}
      onConfirm={() => void lobbyEntry.enter({ mayLeaveCurrentLobby: true })}
      onCancel={onCancel}
    >
      {describeQuestion()}
    </Confirmation>
  );
}
