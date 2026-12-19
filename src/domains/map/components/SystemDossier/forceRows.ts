import type { PlayerData } from "@/entities/data/types";
import type { Tile } from "@/entities/game/types";
import type { Tiles } from "@/entities/game/anomalies";
import type { BattleAttackerPick } from "@/state/appStore";
import { summarizeZone, type UnitRow } from "./fleetMath";

/*
 * The unit rows a faction brings to a fight, read zone by zone. Shared by the
 * battle calculator links and the combat odds panel, so both gather the same
 * forces.
 */

export type PlayerFor = (faction: string) => PlayerData | undefined;

/** Every unit row a faction has in one zone. */
export function factionRows(
  unitsByFaction: Tile["unitsByFaction"] | undefined,
  faction: string,
  playerFor: PlayerFor,
): UnitRow[] {
  return (
    summarizeZone(unitsByFaction, playerFor, () => false).find(
      (summary) => summary.faction === faction,
    )?.rows ?? []
  );
}

export const isPds = (row: UnitRow) => row.unit.baseType === "pds";
export const isMech = (row: UnitRow) => row.unit.baseType === "mech";
export const isShip = (row: UnitRow) => !!row.unit.isShip;
export const isGroundForce = (row: UnitRow) => !!row.unit.isGroundForce;

/**
 * The forces a picked attacker brings out of its zones. From a planet, its
 * ground forces there; from any zone of a system, whatever it has in that
 * system's space area, ships and ground forces waiting to land, counted once
 * however many zones of the system are picked.
 */
export function pickedAttackerRows(
  tiles: Tiles,
  picks: BattleAttackerPick[],
  playerFor: PlayerFor,
): UnitRow[] {
  const rows: UnitRow[] = [];
  const positions = new Set(picks.map((pick) => pick.position));
  for (const position of positions) {
    const tile = tiles[position];
    if (!tile) continue;
    for (const pick of picks) {
      if (pick.position !== position || !pick.planetId) continue;
      const planet = tile.planets[pick.planetId];
      if (!planet) continue;
      rows.push(
        ...factionRows(planet.unitsByFaction, pick.faction, playerFor).filter(
          isGroundForce,
        ),
      );
    }
    const faction = picks[0].faction;
    rows.push(
      ...factionRows(tile.unitsByFaction, faction, playerFor).filter(
        (row) => isShip(row) || isGroundForce(row),
      ),
    );
  }
  return rows;
}
