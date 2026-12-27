import { useState } from "react";

import { HubError, type Csrf } from "../api/hub";
import { useAction } from "./useAction";

/** Someone else was faster, so the page shows something that is over. */
function isOutdated(error: unknown): boolean {
  return (
    error instanceof HubError &&
    [
      "VERSION_STATUS_CONFLICT",
      "INVITATION_NOT_FOUND",
      "ACCOUNT_NOT_FOUND",
    ].includes(error.code)
  );
}

/**
 * Changes an entry of a list and loads the list again. Remembers what has been
 * done, because the entry may no longer be in the list to show it.
 */
export function useListChange<Done extends object>(
  reload: () => Promise<void>,
) {
  const { isRunning, error, run, clearError } = useAction();
  const [done, setDone] = useState<Done>();

  /** Returns whether it worked. */
  async function change(
    sendChange: (csrf: Csrf) => Promise<void>,
    whatIsDone: Done,
  ): Promise<boolean> {
    setDone(undefined);
    // Loads as part of the action: until then, the buttons stay disabled.
    const hasWorked = await run(async (csrf) => {
      try {
        await sendChange(csrf);
      } catch (caughtError) {
        if (isOutdated(caughtError)) await reload();
        throw caughtError;
      }
      await reload();
    });
    if (hasWorked) setDone(whatIsDone);
    return hasWorked;
  }

  return { isRunning, error, done, change, clearError };
}
