import { useState } from "react";

import { HubError, joinLobby } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { Icon } from "../../ui/Icon";
import { ErrorMessage } from "../../ui/states";
import { commonTexts } from "../../ui/texts";
import { SwitchConfirmation } from "./SwitchConfirmation";
import { lobbyTexts } from "./texts";
import { useLobbyEntry } from "./useLobbyEntry";

function readInvite(value: string) {
  const input = value.trim();
  if (/^[a-z0-9]{8}$/i.test(input)) return input;
  if (URL.canParse(input)) {
    const link = new URL(input);
    const code = /^\/join\/([a-z0-9]{8})\/?$/i.exec(link.pathname)?.[1];
    if (link.origin === window.location.origin && code) return code;
  }
  throw new HubError("INVITE_LINK_INVALID");
}

function showDialog(dialog: HTMLDialogElement | null) {
  if (dialog && !dialog.open) dialog.showModal();
}

export function InviteCodeForm({
  onJoined,
}: {
  onJoined?: () => Promise<void>;
}) {
  const texts = useTexts(lobbyTexts);
  const common = useTexts(commonTexts);
  const [invitation, setInvitation] = useState<string>();
  const lobbyEntry = useLobbyEntry(
    (csrf, mayLeaveCurrentLobby) =>
      joinLobby(csrf, readInvite(invitation ?? ""), mayLeaveCurrentLobby),
    { onJoined },
  );
  const { isRunning, isAsking, error } = lobbyEntry;
  return (
    <>
      <button
        type="button"
        className="open-invitation"
        aria-haspopup="dialog"
        onClick={() => setInvitation("")}
      >
        <Icon name="link" />
        {texts.openInvitation}
      </button>
      {invitation !== undefined && (
        <dialog
          ref={showDialog}
          className="invite-dialog"
          aria-labelledby="invite-title"
          onCancel={(event) => {
            if (isRunning) event.preventDefault();
          }}
          onClose={() => {
            setInvitation(undefined);
            lobbyEntry.reset();
          }}
        >
          <h2 id="invite-title">{texts.openInvitation}</h2>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!isRunning && !isAsking) void lobbyEntry.enter();
            }}
          >
            <label htmlFor="invite-code">{texts.linkOrCode}</label>
            <input
              id="invite-code"
              value={invitation}
              required
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              readOnly={isRunning || isAsking}
              aria-invalid={error !== undefined}
              aria-describedby={error && "invite-code-error"}
              onChange={(event) => {
                setInvitation(event.target.value);
                lobbyEntry.reset();
              }}
            />
            {error && <ErrorMessage id="invite-code-error" error={error} />}
            {isAsking ? (
              <SwitchConfirmation
                lobbyEntry={lobbyEntry}
                onCancel={lobbyEntry.reset}
              />
            ) : (
              <div className="row">
                <button
                  type="submit"
                  disabled={isRunning || !invitation.trim()}
                >
                  {isRunning ? texts.joining : texts.join}
                  <Icon name="arrow" />
                </button>
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={(event) =>
                    event.currentTarget.closest("dialog")?.close()
                  }
                >
                  {common.cancel}
                </button>
              </div>
            )}
          </form>
        </dialog>
      )}
    </>
  );
}
