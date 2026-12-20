import type { MouseEvent, ReactNode } from "react";
import cx from "clsx";
import { MAX_COUNT, unitImage } from "./fleet";
import type { OddsUnit } from "./prefill";
import styles from "./UnitTray.module.css";

/** Sustaining units show one damage pip per unit up to this many; past it, a stepper. */
const MAX_PIPS = 6;

/** Marks which of a stack of sustaining units are damaged, one pip each. */
function DamagePips({
  unit,
  onDamaged,
}: {
  unit: OddsUnit;
  onDamaged: (damaged: number) => void;
}) {
  if (unit.count > MAX_PIPS) {
    return (
      <span className={styles.damageStepper}>
        <button
          type="button"
          aria-label={`One fewer damaged ${unit.name}`}
          disabled={unit.damaged === 0}
          onClick={() => onDamaged(unit.damaged - 1)}
        >
          −
        </button>
        <span>
          {unit.damaged}
          <span className={styles.srOnly}> damaged</span>
        </span>
        <button
          type="button"
          aria-label={`One more damaged ${unit.name}`}
          disabled={unit.damaged >= unit.count}
          onClick={() => onDamaged(unit.damaged + 1)}
        >
          +
        </button>
      </span>
    );
  }
  return (
    <span
      className={styles.pips}
      role="group"
      aria-label={`Damaged ${unit.name}: ${unit.damaged} of ${unit.count}`}
    >
      {Array.from({ length: unit.count }, (_, index) => {
        const damaged = index < unit.damaged;
        return (
          <button
            key={index}
            type="button"
            className={styles.pip}
            data-damaged={damaged || undefined}
            aria-label={`${index + 1} damaged`}
            aria-pressed={unit.damaged === index + 1}
            onClick={() =>
              onDamaged(unit.damaged === index + 1 ? index : index + 1)
            }
          />
        );
      })}
    </span>
  );
}

/**
 * One unit type as a piece of plastic: tap it to put another in the fight,
 * the minus (or a right click) to take one back. A type at zero sits greyed
 * in reserve, ready to be tapped in.
 */
export function UnitTile({
  unit,
  image,
  note,
  onCount,
  onDamaged,
}: {
  unit: OddsUnit;
  image: string;
  /** A line under the name, such as where the count came from. */
  note?: string;
  onCount: (count: number) => void;
  onDamaged?: (damaged: number) => void;
}) {
  const inFight = unit.count > 0;
  const removeOne = (event?: MouseEvent) => {
    event?.preventDefault();
    if (inFight) onCount(unit.count - 1);
  };
  return (
    <div className={cx(styles.tile, !inFight && styles.reserve)}>
      <button
        type="button"
        className={styles.add}
        aria-label={`Add a ${unit.name}, ${unit.count} in the fight`}
        title={
          inFight
            ? `${unit.name}: tap to add, right-click to remove`
            : `${unit.name}: tap to add to the fight`
        }
        disabled={unit.count >= MAX_COUNT}
        onClick={() => onCount(unit.count + 1)}
        onContextMenu={removeOne}
      >
        <img className={styles.plastic} src={image} alt="" draggable={false} />
        <span key={unit.count} className={styles.count} aria-hidden>
          {inFight ? unit.count : "+"}
        </span>
        <span className={styles.name}>{unit.name}</span>
        {note && <span className={styles.note}>{note}</span>}
      </button>
      {inFight && (
        <button
          type="button"
          className={styles.remove}
          aria-label={`Remove a ${unit.name}`}
          onClick={() => removeOne()}
        >
          −
        </button>
      )}
      {unit.sustains && inFight && onDamaged && (
        <DamagePips unit={unit} onDamaged={onDamaged} />
      )}
    </div>
  );
}

/** A side's unit types laid out as tiles, ships and ground forces apart in an invasion. */
export function UnitTray({
  units,
  colorAlias,
  split,
  label,
  extra,
  onUnit,
}: {
  units: OddsUnit[];
  colorAlias: string;
  /** Lays ships and ground forces out in two labelled rows. */
  split: boolean;
  label: string;
  /** Set apart at the end of the tray, such as the side's PDS. */
  extra?: ReactNode;
  onUnit: (unit: OddsUnit) => void;
}) {
  const tile = (unit: OddsUnit) => (
    <UnitTile
      key={unit.asyncId}
      unit={unit}
      image={unitImage(colorAlias, unit.asyncId)}
      onCount={(count) => onUnit({ ...unit, count })}
      onDamaged={(damaged) => onUnit({ ...unit, damaged })}
    />
  );
  const apart = extra && (
    <>
      <span className={styles.apart} aria-hidden />
      {extra}
    </>
  );
  if (!split) {
    return (
      <div className={styles.tray} role="group" aria-label={label}>
        {units.map(tile)}
        {apart}
      </div>
    );
  }
  const rows = [
    { name: "In space", list: units.filter((unit) => unit.ship) },
    { name: "On the ground", list: units.filter((unit) => !unit.ship) },
  ].filter((row) => row.list.length > 0);
  return (
    <div className={styles.split}>
      {rows.map((row, index) => (
        <div key={row.name} className={styles.zone}>
          <span className={styles.zoneName}>{row.name}</span>
          <div
            className={styles.tray}
            role="group"
            aria-label={`${label}, ${row.name.toLowerCase()}`}
          >
            {row.list.map(tile)}
            {index === rows.length - 1 && apart}
          </div>
        </div>
      ))}
    </div>
  );
}
