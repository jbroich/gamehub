import type { ReactNode } from "react";

import type { HubError } from "../api/hub";
import { focusOnce } from "./Confirmation";
import { ErrorMessage } from "./states";

/**
 * Says what became of a change. The button that was pressed may be gone by
 * then, so keyboard and screen reader continue here.
 */
export function ChangeResult({
  error,
  children,
}: {
  error?: HubError | undefined;
  /** What has been done, or nothing yet. */
  children?: ReactNode;
}) {
  if (error) {
    return (
      <div className="result" ref={focusOnce} tabIndex={-1}>
        <ErrorMessage error={error} />
      </div>
    );
  }
  if (!children) return null;
  return (
    <p className="result" role="status" ref={focusOnce} tabIndex={-1}>
      {children}
    </p>
  );
}
