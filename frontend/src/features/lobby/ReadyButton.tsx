import { changeReady } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ErrorMessage } from "../../ui/states";
import { lobbyTexts } from "./texts";

/** Only for members, because the host always counts as ready. */
export function ReadyButton({
  lobbyId,
  isReady,
  isInterrupted,
}: {
  lobbyId: string;
  isReady: boolean;
  isInterrupted: boolean;
}) {
  const texts = useTexts(lobbyTexts);
  const { error, run } = useAction();
  return (
    <>
      {error && <ErrorMessage error={error} />}
      <button
        type="button"
        className={isReady ? "" : "primary"}
        // Not while it is running: the button would lose the focus, and sending
        // the same twice does no harm.
        disabled={isInterrupted}
        onClick={() => void run((csrf) => changeReady(csrf, lobbyId, !isReady))}
      >
        {isReady ? texts.getUnready : texts.getReady}
      </button>
    </>
  );
}
