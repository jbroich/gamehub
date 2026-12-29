import { useId, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { useTexts } from "../i18n/language";
import { Icon } from "./Icon";
import { commonTexts } from "./texts";

/** Outside of the component, so that React calls it only once. */
function openDialog(dialog: HTMLDialogElement | null) {
  if (!dialog || dialog.open) return;
  dialog.showModal();
  // Browsers focus the first button, and holding Enter would then press it.
  dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
}

/** Open as long as it is rendered, above everything else. */
export function Dialog({
  title,
  className = "",
  isLocked = false,
  onClose,
  children,
}: {
  title: string;
  className?: string;
  /** While something is running that has to be waited for. */
  isLocked?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const texts = useTexts(commonTexts);
  const titleId = useId();
  // Outside of the page, because its parts may be skewed or cut.
  return createPortal(
    <dialog
      className={`dialog ${className}`}
      aria-labelledby={titleId}
      ref={openDialog}
      onCancel={(event) => {
        if (isLocked) event.preventDefault();
      }}
      onClose={onClose}
      onClick={(event) => {
        // The content fills the dialog, so this is the area around it.
        const { left, right, top, bottom } =
          event.currentTarget.getBoundingClientRect();
        const isOutside =
          event.target === event.currentTarget &&
          (event.clientX < left ||
            event.clientX > right ||
            event.clientY < top ||
            event.clientY > bottom);
        if (isOutside && !isLocked) onClose();
      }}
    >
      <div className="dialog-head">
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="close"
          aria-label={texts.close}
          disabled={isLocked}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>,
    document.body,
  );
}
