import { getPlanetData } from "@/entities/lookup/planets";
import type { SideKey } from "./draft";
import type { CombatOddsScope } from "./types";

export const SCOPE_LABELS: Record<CombatOddsScope, string> = {
  SPACE: "Space",
  GROUND: "Ground",
  CAMPAIGN: "Space + invasion",
};

export const SIDE_LABELS: Record<SideKey, string> = {
  attacker: "Attacker",
  defender: "Defender",
};

export const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

export const planetName = (planetId: string) =>
  getPlanetData(planetId)?.name ?? planetId;
