import { useCallback } from "react";

import {
  callPlayer,
  findCallablePlayers,
  HubError,
  type CallablePlayer,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ErrorMessage } from "../../ui/states";
import { usePolling } from "../../ui/usePolling";
import { FriendMark } from "../friends/FriendMark";
import { useFriends } from "../friends/PlayerNewsProvider";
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
  const { isFriend } = useFriends();
  const { isRunning, error, run } = useAction();

  async function call(userId: string) {
    await run((csrf) => callPlayer(csrf, lobbyId, userId));
    // Also after a refusal: the player may have left in the meantime.
    await refresh();
  }

  async function callAll(userIds: string[]) {
    await run(async (csrf) => {
      for (const userId of userIds) {
        try {
          await callPlayer(csrf, lobbyId, userId);
        } catch (error) {
          // Whoever has just left does not keep the others from their invitation.
          if (
            !(error instanceof HubError) ||
            error.code !== "PLAYER_NOT_AVAILABLE"
          ) {
            throw error;
          }
        }
      }
    });
    await refresh();
  }

  if (!players) return null;
  // Friends first, and otherwise in the order of the hub.
  const sortedPlayers = players.toSorted(
    (first, second) =>
      Number(isFriend(second.userId)) - Number(isFriend(first.userId)),
  );
  const onlinePlayers = sortedPlayers.filter(({ online }) => online);
  const otherPlayers = sortedPlayers.filter(({ online }) => !online);
  const uninvitedUserIds = onlinePlayers
    .filter(({ call: callStatus }) => !callStatus)
    .map(({ userId }) => userId);
  const showPlayers = (shownPlayers: CallablePlayer[]) => (
    <ul>
      {shownPlayers.map(({ userId, displayName, call: callStatus }) => (
        <li key={userId}>
          <PlayerPicture look={looks[userId]} />
          <PlayerName name={displayName} look={looks[userId]} />
          {isFriend(userId) && <FriendMark />}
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
      <div className="callable-head">
        <h3>{texts.online}</h3>
        {uninvitedUserIds.length > 1 && (
          <button
            type="button"
            className="plain"
            disabled={isRunning || isInterrupted}
            onClick={() => void callAll(uninvitedUserIds)}
          >
            {texts.inviteAll}
          </button>
        )}
      </div>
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
