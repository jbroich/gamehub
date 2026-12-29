import { useState } from "react";

import type { HubError, LobbyDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { ChangeResult } from "../../ui/ChangeResult";
import { Confirmation } from "../../ui/Confirmation";
import { Dialog } from "../../ui/Dialog";
import { lobbyTexts } from "./texts";

export function LeaveLobby({
  lobby,
  error,
  isDisabled,
  onLeave,
}: {
  lobby: LobbyDetails;
  error: HubError | undefined;
  isDisabled: boolean;
  onLeave: () => void;
}) {
  const texts = useTexts(lobbyTexts);
  const [isConfirming, setIsConfirming] = useState(false);

  function describeConsequence(): string {
    const isHost = lobby.members.some((member) => member.you && member.host);
    if (!isHost) return texts.leaveAsMember;
    // The hub sorts them by when they joined.
    const nextHost = lobby.members.find((member) => !member.you);
    if (nextHost) return texts.leaveAsHost(nextHost.displayName);
    return lobby.status === "IN_GAME"
      ? texts.leaveAsLastInGame
      : texts.leaveAsLast;
  }

  return (
    <>
      <button
        type="button"
        className="plain"
        disabled={isDisabled}
        onClick={() => setIsConfirming(true)}
      >
        {texts.leave}
      </button>
      {isConfirming && (
        <Dialog title={texts.leave} onClose={() => setIsConfirming(false)}>
          <ChangeResult error={error} />
          <Confirmation
            confirmLabel={texts.leaveConfirm}
            cancelLabel={texts.stay}
            isRunning={isDisabled}
            onConfirm={onLeave}
            onCancel={() => setIsConfirming(false)}
          >
            {describeConsequence()}
          </Confirmation>
        </Dialog>
      )}
    </>
  );
}
