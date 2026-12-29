import type { ReactNode } from "react";

import { useTexts } from "../i18n/language";
import { commonTexts } from "./texts";

/** Asks before something that cannot be undone. */
export function Confirmation({
  children,
  confirmLabel,
  cancelLabel,
  isRunning,
  onConfirm,
  onCancel,
}: {
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  isRunning: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const texts = useTexts(commonTexts);
  return (
    <div className="confirmation">
      {/* Not the button, or holding Enter would confirm right away. */}
      <p ref={focusOnce} tabIndex={-1} data-initial-focus>
        {children}
      </p>
      <div className="row">
        <button
          type="button"
          className="danger"
          disabled={isRunning}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
        <button type="button" disabled={isRunning} onClick={onCancel}>
          {cancelLabel ?? texts.cancel}
        </button>
      </div>
    </div>
  );
}

/** Outside of the component, so that React calls it only once. */
export function focusOnce(text: HTMLElement | null) {
  text?.focus();
}
