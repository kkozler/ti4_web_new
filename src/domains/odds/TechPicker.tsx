import { useId, useRef } from "react";
import { Combobox } from "@base-ui/react/combobox";
import { getPortalRoot } from "@/ds";
import type { CombatOddsTech } from "./types";
import styles from "./TechPicker.module.css";

/** Chooses a side's technologies, filtered by typing part of a name. */
export function TechPicker({
  techs,
  value,
  onChange,
}: {
  techs: CombatOddsTech[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const inputId = useId();
  const chipsRef = useRef<HTMLDivElement>(null);
  const names = new Map(techs.map((tech) => [tech.id, tech.name]));
  const nameOf = (id: string) => names.get(id) ?? id;

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={inputId}>
        Technologies
      </label>
      <Combobox.Root
        multiple
        items={techs.map((tech) => tech.id)}
        value={value}
        onValueChange={(next) => onChange(next ?? [])}
        itemToStringLabel={nameOf}
      >
        <Combobox.Chips ref={chipsRef} className={styles.control}>
          <Combobox.Value>
            {(selected: string[]) =>
              selected.map((id) => (
                <Combobox.Chip
                  key={id}
                  className={styles.chip}
                  aria-label={nameOf(id)}
                >
                  {nameOf(id)}
                  <Combobox.ChipRemove
                    className={styles.chipRemove}
                    aria-label={`Remove ${nameOf(id)}`}
                  >
                    ×
                  </Combobox.ChipRemove>
                </Combobox.Chip>
              ))
            }
          </Combobox.Value>
          <Combobox.Input
            id={inputId}
            className={styles.input}
            placeholder={value.length ? "" : "Search technologies"}
          />
        </Combobox.Chips>
        <Combobox.Portal container={getPortalRoot()}>
          <Combobox.Positioner
            className={styles.positioner}
            sideOffset={4}
            anchor={chipsRef}
          >
            <Combobox.Popup className={styles.popup}>
              <Combobox.Empty className={styles.empty}>
                No technology matches
              </Combobox.Empty>
              <Combobox.List>
                {(id: string) => (
                  <Combobox.Item key={id} value={id} className={styles.item}>
                    <Combobox.ItemIndicator className={styles.check}>
                      ✓
                    </Combobox.ItemIndicator>
                    <span>{nameOf(id)}</span>
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </div>
  );
}
