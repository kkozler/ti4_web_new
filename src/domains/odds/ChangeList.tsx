import type { CSSProperties } from "react";
import cx from "clsx";
import type { FactionHelpers } from "@/domains/map/components/SystemDossier/useFactionHelpers";
import type { Change } from "./scenario";
import styles from "./ChangeList.module.css";

/** Words for a change that a screen reader says in place of its sign. */
const SPOKEN: Record<Change["sign"], string> = {
  "+": "added",
  "−": "removed",
  "~": "changed",
};

/**
 * Changes as a run of small chips, each edged in the colour of the side it is
 * about. `limit` folds the rest into a count.
 */
export function ChangeList({
  changes,
  helpers,
  limit,
  nowrap = false,
  className,
}: {
  changes: Change[];
  helpers: FactionHelpers;
  limit?: number;
  /** Keep to one line, clipping what does not fit. */
  nowrap?: boolean;
  className?: string;
}) {
  const shown = limit ? changes.slice(0, limit) : changes;
  const hidden = changes.length - shown.length;
  return (
    <ul className={cx(styles.list, nowrap && styles.nowrap, className)}>
      {shown.map((change, index) => (
        <li
          key={index}
          className={styles.chip}
          data-sign={change.sign}
          style={
            change.faction
              ? ({ "--pc": helpers.rgb(change.faction) } as CSSProperties)
              : undefined
          }
          title={
            change.faction
              ? `${helpers.displayName(change.faction)}: ${change.text}`
              : change.text
          }
        >
          {change.sign !== "~" && (
            <span className={styles.sign} aria-hidden>
              {change.sign}
            </span>
          )}
          <span className={styles.srOnly}>
            {change.faction ? `${helpers.displayName(change.faction)} ` : ""}
            {SPOKEN[change.sign]}:{" "}
          </span>
          {change.text}
        </li>
      ))}
      {hidden > 0 && <li className={styles.more}>+{hidden} more</li>}
    </ul>
  );
}
