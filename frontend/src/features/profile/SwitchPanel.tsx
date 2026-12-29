import { useId } from "react";

import type { Csrf } from "../../api/hub";
import { useAction } from "../../login/useAction";
import { ErrorMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";

/** A setting that is either on or off and saved right away. */
export function SwitchPanel({
  title,
  label,
  hint,
  load,
  save,
}: {
  title: string;
  label: string;
  hint: string;
  /** Has to be stable, like for `useLoading`. */
  load: () => Promise<boolean>;
  save: (csrf: Csrf, isOn: boolean) => Promise<void>;
}) {
  const hintId = useId();
  const setting = useLoading(load);
  const { isRunning, error, run } = useAction();

  async function change(isOn: boolean) {
    await run(async (csrf) => {
      await save(csrf, isOn);
      await setting.reload();
    });
  }

  return (
    <div className="panel">
      <h2>{title}</h2>
      <LoadedContent {...setting}>
        {(isOn) => (
          <div className="choices switch">
            <label>
              <input
                type="checkbox"
                checked={isOn}
                disabled={isRunning}
                aria-describedby={hintId}
                onChange={(event) => void change(event.target.checked)}
              />
              <span>
                {label}
                <span id={hintId} className="muted">
                  {hint}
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
