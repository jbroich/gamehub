import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { joinLobby, joinLobbyWithoutCode, type Csrf } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { RequireLogin } from "../../login/RequireLogin";
import { ChangeResult } from "../../ui/ChangeResult";
import { commonTexts } from "../../ui/texts";
import { SwitchConfirmation } from "./SwitchConfirmation";
import { lobbyTexts } from "./texts";
import { useLobbyEntry, type LobbyEntry } from "./useLobbyEntry";

/** Where an invite link leads. */
export function JoinPage() {
  const { inviteCode = "" } = useParams();
  const texts = useTexts(lobbyTexts);
  return (
    <>
      <h1>{texts.join}</h1>
      <JoinRightAway
        key={inviteCode}
        sendEntry={(csrf, mayLeaveCurrentLobby) =>
          joinLobby(csrf, inviteCode, mayLeaveCurrentLobby)
        }
      />
    </>
  );
}

/** Where a notification about a call leads. */
export function CallPage() {
  const { lobbyId = "" } = useParams();
  const texts = useTexts(lobbyTexts);
  return (
    <>
      <h1>{texts.join}</h1>
      <JoinRightAway
        key={lobbyId}
        sendEntry={(csrf, mayLeaveCurrentLobby) =>
          joinLobbyWithoutCode(csrf, lobbyId, mayLeaveCurrentLobby)
        }
      />
    </>
  );
}

function JoinRightAway({
  sendEntry,
}: {
  sendEntry: (csrf: Csrf, mayLeaveCurrentLobby: boolean) => Promise<void>;
}) {
  const texts = useTexts(lobbyTexts);
  const { login } = useLogin();
  const lobbyEntry = useLobbyEntry(sendEntry, { isPageReplaced: true });
  const [hasAnswer, setHasAnswer] = useState(false);

  // Opening the link is enough, but it only counts once.
  const hasStarted = useRef(false);
  useEffect(() => {
    if (login.state !== "LOGGED_IN" || hasStarted.current) return;
    hasStarted.current = true;
    void lobbyEntry.enter().then(() => setHasAnswer(true));
  }, [login.state, lobbyEntry]);

  return (
    <RequireLogin explanation={texts.logInToJoin}>
      {() =>
        hasAnswer ? (
          <JoinAnswer lobbyEntry={lobbyEntry} />
        ) : (
          <p role="status">{texts.joining}</p>
        )
      }
    </RequireLogin>
  );
}

/** What is left to do if the link did not lead into the lobby right away. */
function JoinAnswer({ lobbyEntry }: { lobbyEntry: LobbyEntry }) {
  const texts = useTexts(lobbyTexts);
  const common = useTexts(commonTexts);
  const navigate = useNavigate();
  const { isRunning, isAsking, error, enter } = lobbyEntry;

  if (isAsking) {
    return (
      <SwitchConfirmation
        lobbyEntry={lobbyEntry}
        onCancel={() => void navigate("/lobby", { replace: true })}
      />
    );
  }
  const isFinal =
    error?.code === "INVITE_CODE_INVALID" ||
    error?.code === "LOBBY_NOT_PUBLIC" ||
    error?.code === "REMOVED_FROM_LOBBY";
  return (
    <>
      <ChangeResult error={error} />
      <div className="row">
        {!isFinal && (
          <button
            type="button"
            disabled={isRunning}
            onClick={() => void enter()}
          >
            {common.tryAgain}
          </button>
        )}
        <Link to="/">{texts.toGames}</Link>
      </div>
    </>
  );
}
