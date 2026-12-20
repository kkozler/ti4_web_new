import type { CSSProperties } from "react";
import cx from "clsx";
import type { CombatOddsResult } from "./types";
import styles from "./ShareBar.module.css";

/**
 * Attacker, draw and defender shares in one bar, in the sides' colours
 * (`--a`, `--d` on an ancestor). A tick marks where the attacker's share
 * stood without plays, so the bar also says how far the plays moved it.
 */
export function ShareBar({
  result,
  baseline = null,
  size = "md",
  className,
}: {
  result: CombatOddsResult;
  baseline?: CombatOddsResult | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <div
      className={cx(styles.bar, styles[size], className)}
      aria-hidden
      style={
        baseline
          ? ({ "--base": `${baseline.attackerWins * 100}%` } as CSSProperties)
          : undefined
      }
    >
      <span
        className={styles.attacker}
        style={{ width: `${result.attackerWins * 100}%` }}
      />
      <span
        className={styles.draw}
        style={{ width: `${result.draws * 100}%` }}
      />
      <span
        className={styles.defender}
        style={{ width: `${result.defenderWins * 100}%` }}
      />
      {baseline && <span className={styles.tick} />}
    </div>
  );
}
