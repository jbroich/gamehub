import type { LobbyDetails } from "../../api/hub";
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
  const { currentLobby } = lobbyEntry;
  return (
    <Confirmation
      confirmLabel={texts.switchLobby}
      cancelLabel={texts.stay}
      isRunning={lobbyEntry.isRunning}
      onConfirm={() => void lobbyEntry.enter({ mayLeaveCurrentLobby: true })}
      onCancel={onCancel}
    >
      {currentLobby
        ? texts.switchFrom(
            currentLobby.game.name,
            findOthersWhoAreThere(currentLobby),
            currentLobby.status === "IN_GAME",
          )
        : texts.switchQuestion}
    </Confirmation>
  );
}

/** During a game, everybody counts, because they are in the game instead. */
const findOthersWhoAreThere = ({ members, status }: LobbyDetails) =>
  members
    .filter(({ you, connected }) => !you && (connected || status === "IN_GAME"))
    .map(({ displayName }) => displayName);
