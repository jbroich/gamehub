import { Link } from "react-router";

import { useTexts } from "../../i18n/language";
import { focusOnce } from "../../ui/Confirmation";
import { EmptyMessage } from "../../ui/states";
import type { LobbyEnding } from "./LobbyConnection";
import { lobbyTexts } from "./texts";

/** Explains why the lobby is gone, because it may happen at any moment. */
export function LobbyEnded({
  ending,
  loadAgain,
}: {
  ending: LobbyEnding | "LEFT";
  loadAgain: () => Promise<void>;
}) {
  const texts = useTexts(lobbyTexts);
  // Whoever left somewhere else has often joined another lobby there.
  const mayBeInAnotherLobby =
    ending === "LEFT_ELSEWHERE" || ending === "UNKNOWN";
  return (
    <EmptyMessage>
      <p className="lobby-ending" ref={focusOnce} tabIndex={-1}>
        {texts.endings[ending]}
      </p>
      <div className="row">
        <Link className="button primary" to="/">
          {texts.toGames}
        </Link>
        {mayBeInAnotherLobby && (
          <button type="button" onClick={() => void loadAgain()}>
            {texts.toCurrentLobby}
          </button>
        )}
      </div>
    </EmptyMessage>
  );
}
