import { useState } from "react";
import { Switch, TextInput, Tooltip } from "@/ds";
import { IconSearch } from "@tabler/icons-react";
import type { CombatOddsSwitch } from "./types";
import styles from "./SidePanel.module.css";

/** Lists longer than this get a filter field. */
const FILTER_FROM = 12;

/**
 * The kinds a play's description names in its closing parentheses, in the
 * order the groups are shown. A play naming none is grouped under "Other".
 */
const KINDS = [
  { kind: "Action Card", heading: "Action cards" },
  { kind: "Promissory Note", heading: "Promissory notes" },
  { kind: "Leader", heading: "Leaders" },
  { kind: "Technology", heading: "Technologies" },
  { kind: "Faction Ability", heading: "Faction abilities" },
  { kind: "Card", heading: "Other cards" },
];

const KIND_SUFFIX = /\s*\(([^()]+)\)\s*$/;

function splitKind(option: CombatOddsSwitch) {
  const match = KIND_SUFFIX.exec(option.description);
  const known = match && KINDS.some((k) => k.kind === match[1]);
  return {
    kind: known ? match[1] : null,
    description: known
      ? option.description.slice(0, match.index)
      : option.description,
  };
}

type Group = {
  heading: string;
  plays: { option: CombatOddsSwitch; description: string }[];
};

function groupPlays(options: CombatOddsSwitch[]): Group[] {
  const byKind = new Map<string | null, Group["plays"]>();
  for (const option of options) {
    const { kind, description } = splitKind(option);
    byKind.set(kind, [...(byKind.get(kind) ?? []), { option, description }]);
  }
  return [
    ...KINDS.map(({ kind, heading }) => ({
      heading,
      plays: byKind.get(kind) ?? [],
    })),
    { heading: "Other", plays: byKind.get(null) ?? [] },
  ].filter((group) => group.plays.length > 0);
}

/**
 * A side's plays — action cards, promissory notes, leaders and the like —
 * grouped by kind so a long list scans, each a switch with its effect on
 * hover.
 */
export function PlaysList({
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
  const filterable = options.length >= FILTER_FROM;
  const needle = filterable ? query.trim().toLowerCase() : "";
  const shown = needle
    ? options.filter((option) =>
        `${option.label} ${option.description}`.toLowerCase().includes(needle),
      )
    : options;
  const groups = groupPlays(shown);

  return (
    <div className={styles.plays}>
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
        <fieldset key={group.heading} className={styles.playGroup}>
          <legend className={styles.playHeading}>{group.heading}</legend>
          <div className={styles.playGrid}>
            {group.plays.map(({ option, description }) => (
              <Switch
                key={option.token}
                size="xs"
                className={styles.play}
                checked={value.includes(option.token)}
                onChange={(event) => {
                  const on = event.currentTarget.checked;
                  onChange(
                    on
                      ? [...value, option.token]
                      : value.filter((token) => token !== option.token),
                  );
                }}
                label={
                  <Tooltip label={description} multiline maw={280}>
                    <span>{option.label}</span>
                  </Tooltip>
                }
              />
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
