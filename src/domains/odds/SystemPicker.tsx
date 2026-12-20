import { useRef } from "react";
import { Combobox } from "@base-ui/react/combobox";
import { getPortalRoot } from "@/ds";
import styles from "./Combobox.module.css";

export type SystemChoice = { position: string; name: string };

/**
 * Chooses the system to fight in. Typing filters by position or system name,
 * so a 40-tile map is a few keystrokes away rather than a long scroll.
 */
export function SystemPicker({
  systems,
  value,
  inputId,
  onChange,
}: {
  systems: SystemChoice[];
  value: string | null;
  inputId: string;
  onChange: (position: string) => void;
}) {
  const groupRef = useRef<HTMLDivElement>(null);
  const names = new Map(systems.map((s) => [s.position, s.name]));
  const labelOf = (position: string) => {
    const name = names.get(position);
    return name ? `${position} · ${name}` : position;
  };

  return (
    <Combobox.Root
      items={systems.map((s) => s.position)}
      value={value}
      onValueChange={(next) => next && onChange(next)}
      itemToStringLabel={labelOf}
      autoHighlight
    >
      <div ref={groupRef} className={styles.single}>
        <Combobox.Input
          id={inputId}
          className={styles.singleInput}
          placeholder="Search by position or name"
        />
        <Combobox.Trigger
          className={styles.singleTrigger}
          aria-label="Show all systems"
        >
          ▾
        </Combobox.Trigger>
      </div>
      <Combobox.Portal container={getPortalRoot()}>
        <Combobox.Positioner
          className={styles.positioner}
          sideOffset={4}
          anchor={groupRef}
        >
          <Combobox.Popup className={styles.popup}>
            <Combobox.Empty className={styles.empty}>
              No system matches
            </Combobox.Empty>
            <Combobox.List>
              {(position: string) => (
                <Combobox.Item
                  key={position}
                  value={position}
                  className={styles.item}
                >
                  <Combobox.ItemIndicator className={styles.check}>
                    ✓
                  </Combobox.ItemIndicator>
                  <span>
                    {names.get(position) ?? position}
                    <span className={styles.itemMeta}>{position}</span>
                  </span>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
