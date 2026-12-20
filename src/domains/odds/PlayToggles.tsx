import { useState } from "react";
import { IconCheck, IconSearch } from "@tabler/icons-react";
import { TextInput, Tooltip } from "@/ds";
import type { CombatOddsSwitch, CombatOddsSwitchKind } from "./types";
import styles from "./SideEditor.module.css";

/** Lists longer than this get a filter field. */
const FILTER_FROM = 12;

/** The order play groups are shown in, with their headings. */
const GROUPS: { kind: CombatOddsSwitchKind; heading: string }[] = [
  { kind: "ACTION_CARD", heading: "Action cards" },
  { kind: "PROMISSORY_NOTE", heading: "Promissory notes" },
  { kind: "LEADER", heading: "Leaders" },
  { kind: "TECHNOLOGY", heading: "Technologies" },
  { kind: "FACTION_ABILITY", heading: "Faction abilities" },
  { kind: "TACTIC", heading: "Tactics" },
  { kind: "OTHER", heading: "Other" },
];

const KNOWN = new Set(GROUPS.map((group) => group.kind));

function groupPlays(options: CombatOddsSwitch[]) {
  return GROUPS.map(({ kind, heading }) => ({
    heading,
    plays: options.filter(
      (option) =>
        option.kind === kind || (kind === "OTHER" && !KNOWN.has(option.kind)),
    ),
  })).filter((group) => group.plays.length > 0);
}

/**
 * A side's plays as a wall of toggles, grouped by the kind the bot gives each
 * one. A toggle that differs from the last calculation carries a dot.
 */
export function PlayToggles({
  options,
  value,
  basis,
  sideName,
  onChange,
}: {
  options: CombatOddsSwitch[];
  value: string[];
  /** The plays on in the run the setup is measured against. */
  basis: string[] | null;
  sideName: string;
  onChange: (value: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const filterable = options.length >= FILTER_FROM;
  const needle = filterable ? query.trim().toLowerCase() : "";
  const shown = needle
    ? options.filter((option) =>
        `${option.label} ${option.description}`.toLowerCase().includes(needle),
      )
    : options;

  return (
    <div className={styles.plays}>
      {filterable && (
        <TextInput
          size="xs"
          aria-label={`Filter ${sideName}'s plays`}
          placeholder="Filter plays"
          leftSection={<IconSearch size={12} />}
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      )}
      {shown.length === 0 && (
        <span className={styles.none}>No play matches “{query.trim()}”</span>
      )}
      {groupPlays(shown).map((group) => (
        <div
          key={group.heading}
          role="group"
          aria-label={group.heading}
          className={styles.playGroup}
        >
          <span className={styles.playHeading} aria-hidden>
            {group.heading}
          </span>
          {group.plays.map((option) => {
            const on = value.includes(option.token);
            const changed = !!basis && basis.includes(option.token) !== on;
            return (
              <Tooltip
                key={option.token}
                label={option.description}
                multiline
                maw={280}
                openDelay={500}
              >
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  className={styles.play}
                  data-changed={changed || undefined}
                  onClick={() =>
                    onChange(
                      on
                        ? value.filter((token) => token !== option.token)
                        : [...value, option.token],
                    )
                  }
                >
                  <span className={styles.playBox} aria-hidden>
                    {on && <IconCheck size={10} stroke={3} />}
                  </span>
                  {option.label}
                </button>
              </Tooltip>
            );
          })}
        </div>
      ))}
    </div>
  );
}
