import { create } from "zustand";
import type { OddsDraft } from "./draft";
import type { Scenario } from "./scenario";
import type { CombatOddsResponse } from "./types";

/** One calculation: the setup it ran, as the editor held it and as the bot read it, and its odds. */
export type Run = {
  id: number;
  /** The request it sent, serialised; equal keys ask the same question. */
  key: string;
  draft: OddsDraft;
  scenario: Scenario;
  response: CombatOddsResponse;
  pinned: boolean;
};

/** Unpinned runs kept per game; the oldest go first. */
const HISTORY = 20;

type Bench = {
  runs: Run[];
  nextId: number;
  /** The run every other is compared with, when the player chose one. */
  referenceId: number | null;
  /** The run the detail panel shows. */
  selectedId: number | null;
  /** The run the setup was last calculated as or loaded from; edits are measured against it. */
  basisId: number | null;
};

const EMPTY: Bench = {
  runs: [],
  nextId: 1,
  referenceId: null,
  selectedId: null,
  basisId: null,
};

type RunStore = {
  benches: Record<string, Bench>;
  record: (gameId: string, run: Omit<Run, "id" | "pinned">) => void;
  togglePin: (gameId: string, id: number) => void;
  setReference: (gameId: string, id: number | null) => void;
  select: (gameId: string, id: number) => void;
  setBasis: (gameId: string, id: number) => void;
  remove: (gameId: string, id: number) => void;
  clearHistory: (gameId: string) => void;
};

function trimmed(runs: Run[]): Run[] {
  let unpinned = runs.filter((run) => !run.pinned).length;
  return runs.filter((run) => {
    if (run.pinned || unpinned <= HISTORY) return true;
    unpinned -= 1;
    return false;
  });
}

const forgetMissing = (bench: Bench): Bench => {
  const has = (id: number | null) =>
    id !== null && bench.runs.some((run) => run.id === id) ? id : null;
  return {
    ...bench,
    referenceId: has(bench.referenceId),
    selectedId: has(bench.selectedId) ?? bench.runs.at(-1)?.id ?? null,
    basisId: has(bench.basisId),
  };
};

/**
 * The Odds tab's workbench per game: every calculation in the order it ran,
 * kept in memory while the player moves between tabs.
 */
export const useRunStore = create<RunStore>((set) => {
  const edit = (gameId: string, change: (bench: Bench) => Bench) =>
    set(({ benches }) => ({
      benches: {
        ...benches,
        [gameId]: forgetMissing(change(benches[gameId] ?? EMPTY)),
      },
    }));
  return {
    benches: {},
    record: (gameId, run) =>
      edit(gameId, (bench) => ({
        ...bench,
        runs: trimmed([
          ...bench.runs,
          { ...run, id: bench.nextId, pinned: false },
        ]),
        nextId: bench.nextId + 1,
        selectedId: bench.nextId,
        basisId: bench.nextId,
      })),
    togglePin: (gameId, id) =>
      edit(gameId, (bench) => ({
        ...bench,
        runs: trimmed(
          bench.runs.map((run) =>
            run.id === id ? { ...run, pinned: !run.pinned } : run,
          ),
        ),
      })),
    setReference: (gameId, id) =>
      edit(gameId, (bench) => ({ ...bench, referenceId: id })),
    select: (gameId, id) =>
      edit(gameId, (bench) => ({ ...bench, selectedId: id })),
    setBasis: (gameId, id) =>
      edit(gameId, (bench) => ({ ...bench, basisId: id, selectedId: id })),
    remove: (gameId, id) =>
      edit(gameId, (bench) => ({
        ...bench,
        runs: bench.runs.filter((run) => run.id !== id),
      })),
    clearHistory: (gameId) =>
      edit(gameId, (bench) => ({
        ...bench,
        runs: bench.runs.filter((run) => run.pinned),
      })),
  };
});

export function useBench(gameId: string): Bench {
  return useRunStore((state) => state.benches[gameId] ?? EMPTY);
}
