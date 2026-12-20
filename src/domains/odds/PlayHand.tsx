import { useState, type CSSProperties } from "react";
import cx from "clsx";
import { IconSearch } from "@tabler/icons-react";
import { TextInput } from "@/ds";
import { PLAY_KINDS, kindOf } from "./fleet";
import type { CombatOddsSwitch } from "./types";
import styles from "./PlayHand.module.css";

/** Hands longer than this get a filter field. */
const FILTER_FROM = 12;

/**
 * A side's plays as a hand of cards, grouped by kind. A card lies face down
 * until it is flipped into play; a card in play stands lifted in its kind's
 * colour. Each card carries its effect on its face.
 */
export function PlayHand({
  options,
  value,
  sideName,
  onChange,
}: {
  options: CombatOddsSwitch[];
  value: string[];
  sideName: string;
  onChange: (value: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [flipped, setFlipped] = useState<string | null>(null);
  const filterable = options.length >= FILTER_FROM;
  const needle = filterable ? query.trim().toLowerCase() : "";
  const shown = needle
    ? options.filter((option) =>
        `${option.label} ${option.description}`.toLowerCase().includes(needle),
      )
    : options;
  const groups = PLAY_KINDS.map((entry) => ({
    ...entry,
    plays: shown.filter((option) => kindOf(option.kind).kind === entry.kind),
  })).filter((group) => group.plays.length > 0);

  const toggle = (token: string) => {
    setFlipped(token);
    onChange(
      value.includes(token)
        ? value.filter((t) => t !== token)
        : [...value, token],
    );
  };

  return (
    <div className={styles.hand}>
      {filterable && (
        <TextInput
          aria-label={`Filter ${sideName}'s plays`}
          placeholder="Filter plays"
          leftSection={<IconSearch size={13} />}
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      )}
      {groups.length === 0 && (
        <span className={styles.none}>No play matches “{query.trim()}”</span>
      )}
      {groups.map((group) => (
        <div
          key={group.kind}
          className={styles.group}
          role="group"
          aria-label={`${sideName}'s ${group.heading.toLowerCase()}`}
          style={{ "--kc": `var(${group.signal})` } as CSSProperties}
        >
          <span className={styles.groupName} aria-hidden>
            {group.heading}
          </span>
          <div className={styles.cards}>
            {group.plays.map((option) => {
              const on = value.includes(option.token);
              return (
                <button
                  key={option.token}
                  type="button"
                  className={cx(styles.card, on && styles.inPlay)}
                  aria-pressed={on}
                  title={option.description}
                  onClick={() => toggle(option.token)}
                >
                  <span
                    key={flipped === option.token ? String(on) : "rest"}
                    className={cx(
                      styles.face,
                      flipped === option.token && styles.flip,
                    )}
                  >
                    <span className={styles.label}>{option.label}</span>
                    <span className={styles.effect}>{option.description}</span>
                    <span className={styles.stamp} aria-hidden>
                      {on ? "In play" : "Play"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
