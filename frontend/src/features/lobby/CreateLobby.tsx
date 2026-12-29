import { useState } from "react";
import { catalogTexts } from "../catalog/texts";
import { Icon } from "../../ui/Icon";
import { createLobby } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { useLoginUrl } from "../../login/useLoginUrl";
import { ChangeResult } from "../../ui/ChangeResult";
import { SwitchConfirmation } from "./SwitchConfirmation";
import { lobbyTexts } from "./texts";
import { useLobbyEntry } from "./useLobbyEntry";

export function CreateLobby({ gameSlug }: { gameSlug: string }) {
  const texts = useTexts(lobbyTexts);
  const { login } = useLogin();
  const loginUrl = useLoginUrl();
  const catalog = useTexts(catalogTexts);
  const [privateLobby, setPrivate] = useState(false);
  const lobbyEntry = useLobbyEntry((csrf, mayLeaveCurrentLobby) =>
    createLobby(csrf, gameSlug, mayLeaveCurrentLobby, privateLobby),
  );

  if (login.state === "LOGGED_OUT") {
    return (
      <a className="button primary" href={loginUrl}>
        {texts.logInToCreate}
      </a>
    );
  }
  if (login.state !== "LOGGED_IN") return null;
  return (
    <>
      <label className="private-choice">
        <input
          type="checkbox"
          checked={privateLobby}
          disabled={lobbyEntry.isRunning || lobbyEntry.isAsking}
          onChange={(event) => setPrivate(event.target.checked)}
        />
        {catalog.isPrivate}
      </label>
      <ChangeResult error={lobbyEntry.error} />
      <button
        type="button"
        className="primary"
        disabled={lobbyEntry.isRunning || lobbyEntry.isAsking}
        onClick={() => void lobbyEntry.enter()}
      >
        <Icon name="play" />
        {texts.create}
      </button>
      {lobbyEntry.isAsking && (
        <SwitchConfirmation
          lobbyEntry={lobbyEntry}
          onCancel={lobbyEntry.reset}
        />
      )}
    </>
  );
}
