import { useEffect, useRef } from "react";

import {
  declineCall,
  joinLobbyWithoutCode,
  type GameCall,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { useAction } from "../../login/useAction";
import { ErrorMessage } from "../../ui/states";
import { LobbyEntryDialog } from "../lobby/LobbyEntryDialog";
import { useLobbyEntry } from "../lobby/useLobbyEntry";
import { usePlayerNews } from "../friends/PlayerNewsProvider";
import { PlayerName, PlayerPicture } from "../shop/PlayerLook";
import { useLooks } from "../shop/useLooks";
import { renewPush } from "./push";
import { callTexts } from "./texts";

const noCalls: GameCall[] = [];

/**
 * Above every page, as long as somebody waits for an answer. Nobody
 * has to know about an interruption: without a connection, there is just
 * nothing new.
 */
export function GameCalls() {
  const texts = useTexts(callTexts);
  const { login } = useLogin();
  const calls = usePlayerNews().news?.calls ?? noCalls;
  const looks = useLooks(calls.map(({ callerUserId }) => callerUserId));
  const declining = useAction();
  const lobbyId = useRef("");
  const entry = useLobbyEntry((csrf, mayLeaveCurrentLobby) =>
    joinLobbyWithoutCode(csrf, lobbyId.current, mayLeaveCurrentLobby),
  );
  const isDisabled = declining.isRunning || entry.isRunning || entry.isAsking;

  const renewing = useRef(false);
  useEffect(() => {
    if (login.state !== "LOGGED_IN" || renewing.current) return;
    renewing.current = true;
    void renewPush(login.profile.csrf).catch(() => undefined);
  }, [login]);

  // The only thing to see of a page in the background.
  useEffect(() => {
    document.title = calls.length > 0 ? `(${calls.length}) GameHub` : "GameHub";
    return () => {
      document.title = "GameHub";
    };
  }, [calls.length]);

  function accept(call: GameCall) {
    lobbyId.current = call.lobbyId;
    void entry.enter();
  }

  return (
    <>
      <LobbyEntryDialog title={texts.join} lobbyEntry={entry} />
      {/* Always there, because screen readers only notice changes in it. */}
      <section
        className="game-calls"
        aria-label={texts.calls}
        aria-live="polite"
      >
        {calls.map((call) => (
          <div key={call.lobbyId} className="panel">
            <PlayerPicture look={looks[call.callerUserId]} />
            <div>
              <p>
                <strong>
                  <PlayerName
                    name={call.callerName}
                    look={looks[call.callerUserId]}
                  />
                </strong>{" "}
                {texts.invitesYou(call.gameName)}
              </p>
              <div className="row">
                <button
                  type="button"
                  className="primary"
                  disabled={isDisabled}
                  onClick={() => accept(call)}
                >
                  {texts.accept}
                </button>
                <button
                  type="button"
                  disabled={isDisabled}
                  onClick={() =>
                    void declining.run((csrf) =>
                      declineCall(csrf, call.lobbyId),
                    )
                  }
                >
                  {texts.decline}
                </button>
              </div>
              {declining.error && <ErrorMessage error={declining.error} />}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
