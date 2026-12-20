import type { Run } from "./runStore";
import {
  compareScenarios,
  sameBattle,
  winsFor,
  type Comparison,
  type Scenario,
} from "./scenario";

/** A run as the ledger reads it, from one faction's point of view. */
export type RunView = {
  run: Run;
  isReference: boolean;
  /** Whether the run asked exactly what the current setup asks. */
  matchesSetup: boolean;
  /** How the run differs from the reference; null for the reference itself. */
  comparison: Comparison | null;
  /** The viewpoint faction's chance to win, when it fought. */
  wins: number | null;
  /** Its change against the reference run, when both are the same battle. */
  delta: number | null;
  /** How far the plays moved it against the same battle with every play off. */
  playsDelta: number | null;
};

/**
 * The run others are compared with: the one the player chose, else the first
 * run of the battle the anchor run is about.
 */
export function referenceRun(
  runs: Run[],
  referenceId: number | null,
  anchor: Run | null,
): Run | null {
  const chosen = runs.find((run) => run.id === referenceId);
  if (chosen) return chosen;
  if (!anchor) return null;
  return runs.find((run) => sameBattle(run.scenario, anchor.scenario)) ?? null;
}

export function viewRun(
  run: Run,
  reference: Run | null,
  currentKey: string | null,
  faction: string,
  factionName: (faction: string) => string,
): RunView {
  const { result, baseline } = run.response;
  const wins = winsFor(run.scenario, result, faction);
  const withoutPlays = winsFor(run.scenario, baseline, faction);
  const isReference = reference?.id === run.id;
  const comparison =
    reference && !isReference
      ? compareScenarios(reference.scenario, run.scenario, factionName)
      : null;
  const referenceWins =
    reference && comparison?.sameBattle
      ? winsFor(reference.scenario, reference.response.result, faction)
      : null;
  return {
    run,
    isReference,
    matchesSetup: run.key === currentKey,
    comparison,
    wins,
    delta:
      wins !== null && referenceWins !== null ? wins - referenceWins : null,
    playsDelta:
      wins !== null && withoutPlays !== null ? wins - withoutPlays : null,
  };
}

/** Pinned runs first, oldest first; then the rest, newest first. */
export function ledgerOrder(runs: Run[]): Run[] {
  return [
    ...runs.filter((run) => run.pinned),
    ...runs.filter((run) => !run.pinned).reverse(),
  ];
}

/** Percentage points, signed: "+8", "−3", "±0". */
export function points(delta: number): string {
  const value = Math.round(delta * 100);
  if (value === 0) return "±0";
  return value > 0 ? `+${value}` : `−${Math.abs(value)}`;
}

/** The scenario a run would be measured from when nothing better is known. */
export function latestOf(runs: Run[], scenario: Scenario | null): Run | null {
  if (!scenario) return runs.at(-1) ?? null;
  return (
    [...runs].reverse().find((run) => sameBattle(run.scenario, scenario)) ??
    runs.at(-1) ??
    null
  );
}
