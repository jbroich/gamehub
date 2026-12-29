import { changeLobbyVisibility, type LobbyDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ErrorMessage } from "../../ui/states";
import { lobbyTexts } from "./texts";

/** Everybody in the lobby sees it, because their names are shown as well. */
export function LobbyVisibility({
  lobby,
  isHost,
  isInterrupted,
}: {
  lobby: LobbyDetails;
  isHost: boolean;
  isInterrupted: boolean;
}) {
  const texts = useTexts(lobbyTexts);
  const { isRunning, error, run } = useAction();
  const isPublic = lobby.visibility === "PUBLIC";
  if (!isHost) {
    return (
      <p className="muted">
        {isPublic ? texts.publicForMembers : texts.privateForMembers}
      </p>
    );
  }
  return (
    <div className="choices switch">
      <label>
        <input
          type="checkbox"
          checked={isPublic}
          disabled={isRunning || isInterrupted}
          aria-describedby="lobby-visibility-hint"
          onChange={(event) => {
            const isVisibleToAll = event.target.checked;
            // The lobby itself brings the new state, like all other changes.
            void run((csrf) =>
              changeLobbyVisibility(csrf, lobby.id, isVisibleToAll),
            );
          }}
        />
        <span>
          {texts.visibleToAll}
          <span id="lobby-visibility-hint" className="muted">
            {texts.visibleToAllHint}
          </span>
        </span>
      </label>
      {error && <ErrorMessage error={error} />}
    </div>
  );
}
