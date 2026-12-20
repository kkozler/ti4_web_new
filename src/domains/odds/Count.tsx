import { useState } from "react";
import cx from "clsx";
import styles from "./SideEditor.module.css";

const clamp = (value: number, max: number) =>
  Math.max(0, Math.min(max, Math.floor(value)));

/**
 * A small whole-number stepper. Arrow keys step by one, Page keys by five;
 * typing replaces the number.
 */
export function Count({
  label,
  value,
  max,
  onChange,
  quiet = false,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
  quiet?: boolean;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const commit = (next: number) => {
    const clamped = clamp(next, max);
    if (clamped !== value) onChange(clamped);
  };
  return (
    <span
      className={cx(styles.count, quiet && value === 0 && styles.countZero)}
    >
      <button
        type="button"
        tabIndex={-1}
        className={styles.countStep}
        aria-label={`Fewer: ${label}`}
        disabled={value <= 0}
        onClick={() => commit(value - 1)}
      >
        −
      </button>
      <input
        className={styles.countInput}
        aria-label={label}
        inputMode="numeric"
        value={typed ?? String(value)}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          const text = event.currentTarget.value.replace(/\D/g, "");
          setTyped(text);
          if (text !== "") commit(Number(text));
        }}
        onBlur={() => setTyped(null)}
        onKeyDown={(event) => {
          const step =
            event.key === "ArrowUp"
              ? 1
              : event.key === "ArrowDown"
                ? -1
                : event.key === "PageUp"
                  ? 5
                  : event.key === "PageDown"
                    ? -5
                    : 0;
          if (!step) return;
          event.preventDefault();
          setTyped(null);
          commit(value + step);
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        className={styles.countStep}
        aria-label={`More: ${label}`}
        disabled={value >= max}
        onClick={() => commit(value + 1)}
      >
        +
      </button>
    </span>
  );
}
