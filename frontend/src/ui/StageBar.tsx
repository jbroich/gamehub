import type { ReactNode } from "react";

import { Icon, type IconName } from "./Icon";

/** The colorful bar with the next big step. */
export function StageBar({
  id,
  icon,
  message,
  children,
}: {
  /** For buttons that are explained by the message. */
  id?: string;
  icon?: IconName;
  /** A `strong` headline and maybe a paragraph. */
  message: ReactNode;
  /** The buttons. */
  children: ReactNode;
}) {
  return (
    <div className="stage-bar">
      <div className="stage-bar-message">
        {icon && <Icon name={icon} />}
        <div id={id} role="status">
          {message}
        </div>
      </div>
      <div className="stage-bar-actions">{children}</div>
    </div>
  );
}
