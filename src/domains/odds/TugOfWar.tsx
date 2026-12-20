import type { CSSProperties } from "react";
import cx from "clsx";
import type { FactionHelpers } from "@/domains/map/components/SystemDossier/useFactionHelpers";
import { visibleTriplet } from "./fleet";
import { percent } from "./labels";
import type { CombatOddsResult } from "./types";
import styles from "./TugOfWar.module.css";

/** How the meter's numbers relate to the setup on the table. */
export type MeterState = "empty" | "fresh" | "stale" | "pending";

/** Percentage points between two shares, signed: "+8", "−3", "±0". */
function pointsBetween(now: number, before: number): string {
  const points = Math.round((now - before) * 100);
  if (points === 0) return "±0";
  return points > 0 ? `+${points}` : `−${Math.abs(points)}`;
}

function trendOf(now: number, before: number): "up" | "down" | undefined {
  const points = Math.round((now - before) * 100);
  if (points === 0) return undefined;
  return points > 0 ? "up" : "down";
}

/** Where the rope's knot sits: the attacker's share plus half the draws. */
const knotAt = (result: CombatOddsResult) =>
  (result.attackerWins + result.draws / 2) * 100;

function End({
  side,
  name,
  wins,
  baselineWins,
}: {
  side: "attacker" | "defender";
  name: string;
  wins: number | null;
  baselineWins: number | null;
}) {
  return (
    <div className={cx(styles.end, styles[side])}>
      <span className={styles.share}>
        {wins === null ? "?" : percent(wins)}
      </span>
      <span className={styles.who}>{name}</span>
      {wins !== null && baselineWins !== null && (
        <span
          className={styles.delta}
          data-trend={trendOf(wins, baselineWins)}
          title={`${percent(baselineWins)} with every play off`}
        >
          {pointsBetween(wins, baselineWins)} from plays
        </span>
      )}
    </div>
  );
}

/**
 * The odds as a tug of war across the battle line. Each side pulls its share
 * of wins from its own end in its colour, draws sit between them, and the
 * knot shows where the fight lands. With plays on, a hollow knot marks where
 * the same fight lands with every play off, so the cards' pull is visible.
 */
export function TugOfWar({
  attacker,
  defender,
  result,
  baseline,
  state,
  helpers,
}: {
  attacker: string;
  defender: string;
  result: CombatOddsResult | null;
  baseline: CombatOddsResult | null;
  state: MeterState;
  helpers: FactionHelpers;
}) {
  const attackerName = helpers.displayName(attacker);
  const defenderName = helpers.displayName(defender);
  const knot = result ? knotAt(result) : 50;
  const ghost = result && baseline ? knotAt(baseline) : null;
  const label = result
    ? `${attackerName} wins ${percent(result.attackerWins)}, draw ${percent(result.draws)}, ${defenderName} wins ${percent(result.defenderWins)}${
        baseline
          ? `. With every play off: ${percent(baseline.attackerWins)}, ${percent(baseline.draws)}, ${percent(baseline.defenderWins)}`
          : ""
      }`
    : "No odds yet";

  return (
    <div
      className={styles.tug}
      data-state={state}
      style={
        {
          "--a": visibleTriplet(helpers.rgb(attacker)),
          "--d": visibleTriplet(helpers.rgb(defender)),
          "--knot": `${knot}%`,
        } as CSSProperties
      }
    >
      <div className={styles.ends}>
        <End
          side="attacker"
          name={attackerName}
          wins={result?.attackerWins ?? null}
          baselineWins={baseline?.attackerWins ?? null}
        />
        <End
          side="defender"
          name={defenderName}
          wins={result?.defenderWins ?? null}
          baselineWins={baseline?.defenderWins ?? null}
        />
      </div>

      <div className={styles.meter} role="img" aria-label={label}>
        <div className={styles.track}>
          <span
            className={styles.pullA}
            style={{ width: `${(result?.attackerWins ?? 0.5) * 100}%` }}
          />
          <span
            className={styles.pullDraw}
            style={{ width: `${(result?.draws ?? 0) * 100}%` }}
          />
          <span
            className={styles.pullD}
            style={{ width: `${(result?.defenderWins ?? 0.5) * 100}%` }}
          />
        </div>
        <span className={styles.line} aria-hidden />
        {ghost !== null && (
          <>
            <span
              className={styles.drift}
              style={{
                left: `${Math.min(ghost, knot)}%`,
                width: `${Math.abs(knot - ghost)}%`,
              }}
              aria-hidden
            />
            <span
              className={styles.ghost}
              style={{ left: `${ghost}%` }}
              aria-hidden
            />
          </>
        )}
        <span className={styles.knot} aria-hidden>
          {state === "empty" ? "?" : null}
        </span>
      </div>

      <div className={styles.under}>
        {result ? (
          <span>
            Draw <b>{percent(result.draws)}</b>
          </span>
        ) : (
          <span>Who takes the system?</span>
        )}
        {baseline && (
          <span className={styles.baseline}>
            <i aria-hidden /> No plays {percent(baseline.attackerWins)} ·{" "}
            {percent(baseline.draws)} · {percent(baseline.defenderWins)}
          </span>
        )}
      </div>
    </div>
  );
}
