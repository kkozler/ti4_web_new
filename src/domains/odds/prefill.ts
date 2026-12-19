import type { Tile } from "@/entities/game/types";
import type { Tiles } from "@/entities/game/anomalies";
import type { BattleAttackerPick } from "@/state/appStore";
import { fightsAsShip } from "@/entities/game/unitModifiers";
import type { PlayerData } from "@/entities/data/types";
import { getUnitData } from "@/entities/lookup/units";
import type { UnitRow } from "@/domains/map/components/SystemDossier/fleetMath";
import {
  factionRows,
  isGroundForce,
  isPds,
  pickedAttackerRows,
  type PlayerFor,
} from "@/domains/map/components/SystemDossier/forceRows";
import type { CombatOddsScope } from "./types";

/**
 * A fight the Odds tab opens on: who attacks whom, where. `planet` is the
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

/** One unit type on one side, as the tab edits it. */
export type OddsUnit = {
  asyncId: string;
  name: string;
  count: number;
  damaged: number;
  sustains: boolean;
  ship: boolean;
  groundForce: boolean;
};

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

const fightsInSpace = (row: UnitRow) =>
  !!row.unit.isShip || fightsAsShip(row.unit);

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
function toUnits(rows: UnitRow[]): OddsUnit[] {
  const byId = new Map<string, OddsUnit>();
  for (const row of rows) {
    const entry = byId.get(row.asyncId) ?? {
      asyncId: row.asyncId,
      name: row.unit.name,
      count: 0,
      damaged: 0,
      sustains: !!row.unit.sustainDamage,
      ship: fightsInSpace(row),
      groundForce: isGroundForce(row),
    };
    entry.count += row.count;
    entry.damaged += row.sustained;
    byId.set(row.asyncId, entry);
  }
  return [...byId.values()];
}

/**
 * Each side's combat units read from the board, ships and ground forces
 * together; the tab shows the ones the chosen combat uses. The attacker
 * brings what it has in the system, or its picked zones; the defender its
 * ships in the space area and its ground forces on the planet.
 */
export function boardUnits(
  tiles: Tiles | undefined,
  position: string,
  planetId: string | null,
  attacker: string,
  defender: string,
  picks: BattleAttackerPick[] | null,
  playerFor: PlayerFor,
): { attacker: OddsUnit[]; defender: OddsUnit[] } {
  const tile = tiles?.[position];
  const planet = planetId ? tile?.planets[planetId] : undefined;
  const space = (faction: string) =>
    tile ? factionRows(tile.unitsByFaction, faction, playerFor) : [];
  const onPlanet = (faction: string) =>
    planet ? factionRows(planet.unitsByFaction, faction, playerFor) : [];

  const attackerRows =
    picks && tiles
      ? pickedAttackerRows(tiles, picks, playerFor)
      : [...space(attacker), ...onPlanet(attacker)];
  const defenderRows = [
    ...space(defender).filter(fightsInSpace),
    ...onPlanet(defender).filter(isGroundForce),
  ];
  const fights = (row: UnitRow) => fightsInSpace(row) || isGroundForce(row);
  return {
    attacker: toUnits(attackerRows.filter(fights)),
    defender: toUnits(defenderRows),
  };
}

/** The PDS a faction has on the planet, or on every planet of the system when none is chosen. */
export function boardPds(
  tile: Tile | undefined,
  planetId: string | null,
  faction: string,
  playerFor: PlayerFor,
): number {
  if (!tile) return 0;
  const planetIds = planetId ? [planetId] : Object.keys(tile.planets);
  return planetIds.reduce(
    (sum, id) =>
      sum +
      factionRows(tile.planets[id]?.unitsByFaction, faction, playerFor)
        .filter(isPds)
        .reduce((count, row) => count + row.count, 0),
    0,
  );
}

/** The unit types a player owns that fight and are not on the side yet. */
export function addableUnits(
  player: PlayerData | undefined,
  present: OddsUnit[],
): OddsUnit[] {
  const taken = new Set(present.map((unit) => unit.asyncId));
  const addable = new Map<string, OddsUnit>();
  for (const unitId of player?.unitsOwned ?? []) {
    const unit = getUnitData(unitId);
    if (!unit || taken.has(unit.asyncId) || addable.has(unit.asyncId)) continue;
    const ship = !!unit.isShip || fightsAsShip(unit);
    const groundForce = !!unit.isGroundForce;
    if (!ship && !groundForce) continue;
    addable.set(unit.asyncId, {
      asyncId: unit.asyncId,
      name: unit.name,
      count: 0,
      damaged: 0,
      sustains: !!unit.sustainDamage,
      ship,
      groundForce,
    });
  }
  return [...addable.values()];
}
