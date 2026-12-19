import type { Tile } from "@/entities/game/types";
import type { Tiles } from "@/entities/game/anomalies";
import type { BattleAttackerPick } from "@/state/appStore";
import { fightsAsShip } from "@/entities/game/unitModifiers";
import type { PlayerData } from "@/entities/data/types";
import { getUnitData } from "@/entities/lookup/units";
import type { UnitRow } from "../fleetMath";
import {
  factionRows,
  isGroundForce,
  isShip,
  pickedAttackerRows,
  type PlayerFor,
} from "../forceRows";
import type {
  CombatOddsRequest,
  CombatOddsScope,
  CombatOddsSide,
} from "./types";

/**
 * A fight the odds panel opens on: who attacks whom, where. `planet` is the
 * planet the fight is about when it opened on one; `picks`, when set, gathers
 * the attacker from the picked zones instead of the defending system.
 */
export type CombatOddsMatchup = {
  position: string;
  planet: string | null;
  attacker: string;
  defender: string;
  picks: BattleAttackerPick[] | null;
  scopes: CombatOddsScope[];
};

/** One unit type on one side, as the panel edits it. */
export type OddsUnit = {
  asyncId: string;
  name: string;
  count: number;
  damaged: number;
  sustains: boolean;
};

export type OddsForce = { faction: string; units: OddsUnit[] };
export type OddsForces = { attacker: OddsForce; defender: OddsForce };

/**
 * The scopes a fight can be run in. A planet's fight is a ground combat, or
 * the whole campaign for it; a space fight is a space combat, and a campaign
 * too when the system has a planet to invade.
 */
export function scopesFor(
  tile: Tile,
  planetId: string | null,
): CombatOddsScope[] {
  if (planetId) return ["GROUND", "CAMPAIGN"];
  return Object.keys(tile.planets).length > 0
    ? ["SPACE", "CAMPAIGN"]
    : ["SPACE"];
}

/**
 * The scopes of a fight over a whole system: the campaign first, since it
 * covers every zone, then the space combat alone.
 */
export function systemScopes(tile: Tile): CombatOddsScope[] {
  return Object.keys(tile.planets).length > 0
    ? ["CAMPAIGN", "SPACE"]
    : ["SPACE"];
}

const fightsInSpace = (row: UnitRow) => isShip(row) || fightsAsShip(row.unit);

/**
 * The planet a campaign invades when the fight did not open on one: the first
 * the defender holds ground forces on, or else the system's first planet.
 */
export function defaultCampaignPlanet(
  tile: Tile,
  defender: string,
  playerFor: PlayerFor,
): string | null {
  const planetIds = Object.keys(tile.planets);
  const garrisoned = planetIds.find((planetId) =>
    factionRows(
      tile.planets[planetId].unitsByFaction,
      defender,
      playerFor,
    ).some(isGroundForce),
  );
  return garrisoned ?? planetIds[0] ?? null;
}

/** Sums rows into one entry per unit type, in the order the types first appear. */
function toForce(faction: string, rows: UnitRow[]): OddsForce {
  const byId = new Map<string, OddsUnit>();
  for (const row of rows) {
    const entry = byId.get(row.asyncId) ?? {
      asyncId: row.asyncId,
      name: row.unit.name,
      count: 0,
      damaged: 0,
      sustains: !!row.unit.sustainDamage,
    };
    entry.count += row.count;
    entry.damaged += row.sustained;
    byId.set(row.asyncId, entry);
  }
  return { faction, units: [...byId.values()] };
}

/**
 * Each side's combat units for the scope, read from the board. Space combat
 * takes the ships in the space area; ground combat takes the defender's
 * ground forces on the planet against the attacker's there and in the space
 * area, waiting to land; a campaign takes both. Structures and bombarding
 * ships stay out: the bot reads those from the system itself.
 */
export function prefillForces(
  tiles: Tiles | undefined,
  matchup: CombatOddsMatchup,
  scope: CombatOddsScope,
  planetId: string | null,
  playerFor: PlayerFor,
): OddsForces {
  const tile = tiles?.[matchup.position];
  const planet = planetId ? tile?.planets[planetId] : undefined;
  const zoneRows = (faction: string) => ({
    space: tile ? factionRows(tile.unitsByFaction, faction, playerFor) : [],
    planet: planet
      ? factionRows(planet.unitsByFaction, faction, playerFor)
      : [],
  });

  const attackerZones = zoneRows(matchup.attacker);
  const attackerRows =
    matchup.picks && tiles
      ? pickedAttackerRows(tiles, matchup.picks, playerFor)
      : [...attackerZones.space, ...attackerZones.planet];
  const defenderZones = zoneRows(matchup.defender);

  const attacker =
    scope === "SPACE"
      ? attackerRows.filter(fightsInSpace)
      : scope === "GROUND"
        ? attackerRows.filter(isGroundForce)
        : attackerRows.filter(
            (row) => fightsInSpace(row) || isGroundForce(row),
          );
  const defender = [
    ...(scope === "GROUND" ? [] : defenderZones.space.filter(fightsInSpace)),
    ...(scope === "SPACE" ? [] : defenderZones.planet.filter(isGroundForce)),
  ];

  return {
    attacker: toForce(matchup.attacker, attacker),
    defender: toForce(matchup.defender, defender),
  };
}

function toSide({ faction, units }: OddsForce): CombatOddsSide {
  const side: CombatOddsSide = { faction, units: {}, damaged: {} };
  for (const unit of units) {
    if (unit.count <= 0) continue;
    side.units[unit.asyncId] = unit.count;
    const damaged = Math.min(unit.damaged, unit.count);
    if (unit.sustains && damaged > 0) side.damaged[unit.asyncId] = damaged;
  }
  return side;
}

export function buildRequest(
  matchup: CombatOddsMatchup,
  scope: CombatOddsScope,
  planetId: string | null,
  forces: OddsForces,
  toggles: string[],
  assumptions: string[],
): CombatOddsRequest {
  return {
    position: matchup.position,
    planet: scope === "SPACE" ? null : planetId,
    scope,
    attacker: toSide(forces.attacker),
    defender: toSide(forces.defender),
    toggles,
    assumptions,
  };
}

/**
 * The unit types a player owns that fight in the scope and are not on the
 * side yet, for "what if I bring more" questions.
 */
export function addableUnits(
  player: PlayerData | undefined,
  scope: CombatOddsScope,
  present: OddsUnit[],
): OddsUnit[] {
  const taken = new Set(present.map((unit) => unit.asyncId));
  const addable = new Map<string, OddsUnit>();
  for (const unitId of player?.unitsOwned ?? []) {
    const unit = getUnitData(unitId);
    if (!unit || taken.has(unit.asyncId) || addable.has(unit.asyncId)) continue;
    const fights =
      scope === "SPACE"
        ? unit.isShip
        : scope === "GROUND"
          ? unit.isGroundForce
          : unit.isShip || unit.isGroundForce;
    if (!fights) continue;
    addable.set(unit.asyncId, {
      asyncId: unit.asyncId,
      name: unit.name,
      count: 0,
      damaged: 0,
      sustains: !!unit.sustainDamage,
    });
  }
  return [...addable.values()];
}
