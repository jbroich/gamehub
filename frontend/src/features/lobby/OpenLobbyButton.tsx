import { createLobby, type CatalogGame } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { Icon } from "../../ui/Icon";
import { LobbyEntryDialog } from "./LobbyEntryDialog";
import { lobbyTexts } from "./texts";
import { useLobbyEntry } from "./useLobbyEntry";

/** From a game into a lobby with one click. The host can still change everything there. */
export function OpenLobbyButton({
  game,
}: {
  game: Pick<CatalogGame, "slug" | "name">;
}) {
  const texts = useTexts(lobbyTexts);
  const lobbyEntry = useLobbyEntry(
    (csrf, mayLeaveCurrentLobby) =>
      createLobby(csrf, game.slug, mayLeaveCurrentLobby),
    { isNewLobby: true },
  );
  return (
    <>
      <LobbyEntryDialog title={texts.openLobby} lobbyEntry={lobbyEntry} />
      <button
        type="button"
        className="primary open-lobby"
        aria-label={texts.openLobbyFor(game.name)}
        disabled={lobbyEntry.isRunning || lobbyEntry.isAsking}
        onClick={() => void lobbyEntry.enter()}
      >
        <Icon name="plus" />
        <span>{texts.openLobby}</span>
      </button>
    </>
  );
}
