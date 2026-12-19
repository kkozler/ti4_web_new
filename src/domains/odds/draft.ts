import type { Tiles } from "@/entities/game/anomalies";
import type { PlayerFor } from "@/domains/map/components/SystemDossier/forceRows";
import {
  boardUnits,
  defaultCampaignPlanet,
  type CombatOddsMatchup,
  type OddsUnit,
} from "./prefill";
import type {
  CombatOddsRequest,
  CombatOddsScope,
  CombatOddsSide,
} from "./types";

/**
 * One side as the Odds tab edits it. `techs` null keeps the side's
 * researched technologies; `pds` null keeps its PDS on the board.
 */
export type OddsSideDraft = {
  faction: string;
  units: OddsUnit[];
  techs: string[] | null;
  pds: number | null;
  switches: string[];
};

/** The combat the Odds tab is set up for. */
export type OddsDraft = {
  position: string | null;
  planet: string | null;
  scope: CombatOddsScope;
  attacker: OddsSideDraft;
  defender: OddsSideDraft;
};

export type SideKey = "attacker" | "defender";

export const SIDES: SideKey[] = ["attacker", "defender"];

export function emptySide(faction: string): OddsSideDraft {
  return { faction, units: [], techs: null, pds: null, switches: [] };
}

/** Whether a unit takes part in the scope's combat. */
export function inScope(unit: OddsUnit, scope: CombatOddsScope): boolean {
  if (scope === "SPACE") return unit.ship;
  if (scope === "GROUND") return unit.groundForce;
  return unit.ship || unit.groundForce;
}

/** The draft's units replaced by what the board holds, keeping every other choice. */
export function withBoardUnits(
  draft: OddsDraft,
  tiles: Tiles | undefined,
  playerFor: PlayerFor,
  picks: CombatOddsMatchup["picks"] = null,
): OddsDraft {
  if (!draft.position) {
    return {
      ...draft,
      attacker: { ...draft.attacker, units: [] },
      defender: { ...draft.defender, units: [] },
    };
  }
  const units = boardUnits(
    tiles,
    draft.position,
    draft.planet,
    draft.attacker.faction,
    draft.defender.faction,
    picks,
    playerFor,
  );
  return {
    ...draft,
    attacker: { ...draft.attacker, units: units.attacker, pds: null },
    defender: { ...draft.defender, units: units.defender, pds: null },
  };
}

/** The tab's draft for a fight the dossier opened it on. */
export function draftForMatchup(
  matchup: CombatOddsMatchup,
  tiles: Tiles | undefined,
  playerFor: PlayerFor,
): OddsDraft {
  const tile = tiles?.[matchup.position];
  const planet =
    matchup.planet ??
    (tile ? defaultCampaignPlanet(tile, matchup.defender, playerFor) : null);
  const draft: OddsDraft = {
    position: matchup.position,
    planet,
    scope: matchup.scopes[0] ?? "SPACE",
    attacker: emptySide(matchup.attacker),
    defender: emptySide(matchup.defender),
  };
  return withBoardUnits(draft, tiles, playerFor, matchup.picks);
}

function toSide(side: OddsSideDraft, scope: CombatOddsScope): CombatOddsSide {
  const wire: CombatOddsSide = {
    faction: side.faction,
    units: {},
    damaged: {},
    techs: side.techs,
    pds: side.pds,
    switches: [...side.switches].sort(),
  };
  for (const unit of side.units) {
    if (unit.count <= 0 || !inScope(unit, scope)) continue;
    wire.units[unit.asyncId] = unit.count;
    const damaged = Math.min(unit.damaged, unit.count);
    if (unit.sustains && damaged > 0) wire.damaged[unit.asyncId] = damaged;
  }
  return wire;
}

/** The request the draft asks for, or null until a system (and, off space, a planet) is chosen. */
export function toRequest(draft: OddsDraft): CombatOddsRequest | null {
  if (!draft.position) return null;
  if (draft.scope !== "SPACE" && !draft.planet) return null;
  if (!draft.attacker.faction || !draft.defender.faction) return null;
  return {
    position: draft.position,
    planet: draft.scope === "SPACE" ? null : draft.planet,
    scope: draft.scope,
    attacker: toSide(draft.attacker, draft.scope),
    defender: toSide(draft.defender, draft.scope),
  };
}
