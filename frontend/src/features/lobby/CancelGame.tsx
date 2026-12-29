import { useState } from "react";

import { cancelSession, type SessionDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { Confirmation } from "../../ui/Confirmation";
import { Dialog } from "../../ui/Dialog";
import { ErrorMessage } from "../../ui/states";
import { playTexts } from "./playTexts";

/** Only for the host. The lobby then shows for everyone how the game ended. */
export function CancelGame({
  session,
  isInterrupted,
}: {
  session: SessionDetails;
  isInterrupted: boolean;
}) {
  const texts = useTexts(playTexts);
  const { isRunning, error, run } = useAction();
  const [isConfirming, setIsConfirming] = useState(false);

  async function cancel() {
    await run((csrf) => cancelSession(csrf, session.id));
    setIsConfirming(false);
  }

  const label = session.rounds > 0 ? texts.end : texts.cancel;
  return (
    <>
      {error && <ErrorMessage error={error} />}
      <button
        type="button"
        className="pale"
        disabled={isRunning || isInterrupted}
        onClick={() => {
          // While it is starting, nobody loses anything yet.
          if (session.status === "STARTING") void cancel();
          else setIsConfirming(true);
        }}
      >
        {label}
      </button>
      {isConfirming && (
        <Dialog title={label} onClose={() => setIsConfirming(false)}>
          <Confirmation
            confirmLabel={texts.cancelConfirm}
            cancelLabel={texts.cancelStay}
            isRunning={isRunning || isInterrupted}
            onConfirm={() => void cancel()}
            onCancel={() => setIsConfirming(false)}
          >
            {session.rounds > 0 ? texts.endWarning : texts.cancelWarning}
          </Confirmation>
        </Dialog>
      )}
    </>
  );
}
