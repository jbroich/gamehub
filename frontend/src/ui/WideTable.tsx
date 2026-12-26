import type { ReactNode } from "react";

/**
 * A table that scrolls by itself on a narrow screen, so that the page does not
 * have to. It takes the focus, because the arrow keys only scroll it then.
 */
export function WideTable({
  label,
  headings,
  children,
}: {
  label: string;
  headings: string[];
  /** The rows. */
  children: ReactNode;
}) {
  return (
    <div className="wide-table" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead>
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** Something that belongs to the row above and needs more room than a cell. */
export function WideRow({
  columnCount,
  children,
}: {
  columnCount: number;
  children: ReactNode;
}) {
  return (
    <tr>
      <td colSpan={columnCount}>
        <div className="wide-row">{children}</div>
      </td>
    </tr>
  );
}
