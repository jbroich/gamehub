import { useState } from "react";

import { joinLobby } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { ErrorMessage } from "../../ui/states";
import { SwitchConfirmation } from "./SwitchConfirmation";
import { lobbyTexts } from "./texts";
import { useLobbyEntry } from "./useLobbyEntry";

export function InviteCodeForm() {
  const texts = useTexts(lobbyTexts);
  const [inviteCode, setInviteCode] = useState("");
  const lobbyEntry = useLobbyEntry((csrf, mayLeaveCurrentLobby) =>
    joinLobby(csrf, inviteCode, mayLeaveCurrentLobby),
  );
  const { isRunning, isAsking, error } = lobbyEntry;
  return (
    <form
      className="panel narrow"
      onSubmit={(event) => {
        event.preventDefault();
        void lobbyEntry.enter();
      }}
    >
      <label htmlFor="invite-code">{texts.inviteCode}</label>
      <div className="row">
        <input
          id="invite-code"
          value={inviteCode}
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          // The question below is about exactly this code.
          readOnly={isRunning || isAsking}
          aria-invalid={error !== undefined}
          aria-describedby={error && "invite-code-error"}
          onChange={(event) => {
            setInviteCode(event.target.value);
            lobbyEntry.reset();
          }}
        />
        <button type="submit" disabled={isRunning || isAsking}>
          {texts.join}
        </button>
      </div>
      {error && <ErrorMessage id="invite-code-error" error={error} />}
      {isAsking && (
        <SwitchConfirmation
          lobbyEntry={lobbyEntry}
          onCancel={lobbyEntry.reset}
        />
      )}
    </form>
  );
}
