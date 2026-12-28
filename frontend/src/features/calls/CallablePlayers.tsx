import { useCallback } from "react";

import {
  callPlayer,
  findCallablePlayers,
  type CallablePlayer,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ErrorMessage } from "../../ui/states";
import { usePolling } from "../../ui/usePolling";
import { PlayerName, PlayerPicture } from "../shop/PlayerLook";
import { useLooks } from "../shop/useLooks";
import { callTexts } from "./texts";

/** Whom the members of a lobby can call with one click. */
export function CallablePlayers({
  lobbyId,
  isInterrupted,
}: {
  lobbyId: string;
  isInterrupted: boolean;
}) {
  const texts = useTexts(callTexts);
  const { content: players, refresh } = usePolling(
    useCallback(() => findCallablePlayers(lobbyId), [lobbyId]),
  );
  const looks = useLooks((players ?? []).map(({ userId }) => userId));
  const { isRunning, error, run } = useAction();

  async function call(userId: string) {
    await run((csrf) => callPlayer(csrf, lobbyId, userId));
    // Also after a refusal: the player may have left in the meantime.
    await refresh();
  }

  if (!players) return null;
  const onlinePlayers = players.filter(({ online }) => online);
  const otherPlayers = players.filter(({ online }) => !online);
  const showPlayers = (shownPlayers: CallablePlayer[]) => (
    <ul>
      {shownPlayers.map(({ userId, displayName, call: callStatus }) => (
        <li key={userId}>
          <PlayerPicture look={looks[userId]} />
          <PlayerName name={displayName} look={looks[userId]} />
          {callStatus ? (
            <span className="badge">{texts[callStatus]}</span>
          ) : (
            <button
              type="button"
              aria-label={texts.inviteName(displayName)}
              disabled={isRunning || isInterrupted}
              onClick={() => void call(userId)}
            >
              {texts.invite}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
  return (
    <div className="callable-players">
      <h3>{texts.online}</h3>
      {error && <ErrorMessage error={error} />}
      {onlinePlayers.length === 0 && (
        <p className="muted">{texts.nobodyOnline}</p>
      )}
      {showPlayers(onlinePlayers)}
      {otherPlayers.length > 0 && (
        <>
          <h3>{texts.reachable}</h3>
          <p className="muted">{texts.reachableHint}</p>
          {showPlayers(otherPlayers)}
        </>
      )}
    </div>
  );
}
