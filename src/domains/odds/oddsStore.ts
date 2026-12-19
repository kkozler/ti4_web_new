import { create } from "zustand";
import { useAppStore } from "@/state/appStore";
import type { OddsDraft } from "./draft";

type OddsStore = {
  /** The Odds tab's combat per game, kept while the player moves between tabs. */
  drafts: Record<string, OddsDraft>;
  /** Bumped each time something asks the game page to show the Odds tab. */
  focus: { gameId: string; at: number } | null;
  setDraft: (gameId: string, draft: OddsDraft) => void;
  /** Sets up the Odds tab on a combat and shows it, closing the system dossier. */
  openOdds: (gameId: string, draft: OddsDraft) => void;
};

export const useOddsStore = create<OddsStore>((set) => ({
  drafts: {},
  focus: null,
  setDraft: (gameId, draft) =>
    set(({ drafts }) => ({ drafts: { ...drafts, [gameId]: draft } })),
  openOdds: (gameId, draft) => {
    useAppStore.getState().closeSystemDossier();
    set(({ drafts, focus }) => ({
      drafts: { ...drafts, [gameId]: draft },
      focus: { gameId, at: (focus?.at ?? 0) + 1 },
    }));
  },
}));
