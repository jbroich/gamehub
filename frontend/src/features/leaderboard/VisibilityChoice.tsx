import { changeVisibility, isHiddenFromLeaderboards } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ErrorMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { leaderboardTexts } from "./texts";

/** In the profile. Not everybody likes to be compared. */
export function VisibilityChoice() {
  const texts = useTexts(leaderboardTexts);
  const hidden = useLoading(isHiddenFromLeaderboards);
  const { isRunning, error, run } = useAction();

  async function change(isVisible: boolean) {
    await run(async (csrf) => {
      await changeVisibility(csrf, !isVisible);
      await hidden.reload();
    });
  }

  return (
    <div className="panel">
      <h2>{texts.title}</h2>
      <LoadedContent {...hidden}>
        {(isHidden) => (
          <div className="choices">
            <label>
              <input
                type="checkbox"
                checked={!isHidden}
                disabled={isRunning}
                aria-describedby="visibility-hint"
                onChange={(event) => void change(event.target.checked)}
              />
              <span>
                {texts.visibility}
                <span id="visibility-hint" className="muted">
                  {texts.visibilityHint}
                </span>
              </span>
            </label>
          </div>
        )}
      </LoadedContent>
      {error && <ErrorMessage error={error} />}
    </div>
  );
}
