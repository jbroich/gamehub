import { useEffect, useRef, type ReactNode } from "react";

import { useTexts } from "../../i18n/language";
import { Icon } from "../../ui/Icon";
import { arcadeTexts } from "./texts";

/** What can be done where the player stands. */
export function SpotPanel({
  title,
  onClose,
  children,
}: {
  title: string;
  /** Nothing if it is always there. */
  onClose: (() => void) | undefined;
  children: ReactNode;
}) {
  const texts = useTexts(arcadeTexts);
  const heading = useRef<HTMLHeadingElement>(null);
  const canClose = onClose !== undefined;

  useEffect(() => {
    // Whoever walked here with the keys would stop walking without the focus.
    if (canClose && document.activeElement instanceof HTMLButtonElement) {
      heading.current?.focus({ preventScroll: true });
    }
  }, [canClose]);

  return (
    <section
      className="spot-panel"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !onClose) return;
        // A dialog on top closes on its own.
        if (event.target instanceof Element && event.target.closest("dialog"))
          return;
        onClose();
      }}
    >
      <div className="spot-head">
        <h2 ref={heading} tabIndex={-1}>
          {title}
        </h2>
        {onClose && (
          <button
            type="button"
            className="plain"
            aria-label={texts.close}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}
