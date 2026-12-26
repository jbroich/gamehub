import { useState } from "react";

import { HubError, type Csrf } from "../api/hub";
import { useLogin } from "./LoginProvider";

/** Trying again could then affect the account of someone else. */
function isLoginChanged(error: unknown): boolean {
  return (
    error instanceof HubError &&
    ["UNAUTHENTICATED", "CSRF_TOKEN_INVALID"].includes(error.code)
  );
}

/** Sends a change to the hub and keeps track of what became of it. */
export function useAction() {
  const { login, handleLoginChanged } = useLogin();
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<HubError>();

  /** Returns whether it worked. */
  async function run(change: (csrf: Csrf) => Promise<void>): Promise<boolean> {
    if (login.state !== "LOGGED_IN") return false;
    setIsRunning(true);
    setError(undefined);
    try {
      await change(login.profile.csrf);
      return true;
    } catch (caughtError) {
      if (isLoginChanged(caughtError)) await handleLoginChanged();
      else {
        setError(
          caughtError instanceof HubError
            ? caughtError
            : new HubError("UNREACHABLE"),
        );
      }
      return false;
    } finally {
      setIsRunning(false);
    }
  }

  return { isRunning, error, run, clearError: () => setError(undefined) };
}
