import type { Tile } from "@/entities/game/types";
import type { PlayerFor } from "@/domains/map/components/SystemDossier/forceRows";
import { SIDES, inScope, type OddsDraft, type SideKey } from "./draft";
import { planetName } from "./labels";
import { boardPds } from "./prefill";
import type {
  CombatOddsResult,
  CombatOddsScope,
  CombatOddsSideOptions,
} from "./types";

/** A unit as it fights in a scenario: in scope, at least one of it. */
export type ScenarioUnit = {
  asyncId: string;
  name: string;
  count: number;
  damaged: number;
};

/**
 * One side with every default resolved: the PDS it really brings, the
 * technologies it really has, and only the plays the bot offers it. Two sides
 * that fight the same have equal snapshots, whatever the draft left implicit.
 */
export type SideScenario = {
  faction: string;
  units: ScenarioUnit[];
  pds: number;
  techs: string[];
  /** Whether the technologies are the side's researched ones. */
  researched: boolean;
  switches: string[];
};

/** The names a scenario's ids had when it was set up, for reading it back later. */
export type ScenarioNames = Record<string, string>;

/** A combat as the simulation sees it, readable on its own. */
export type Scenario = {
  position: string | null;
  systemName: string;
  planet: string | null;
  scope: CombatOddsScope;
  attacker: SideScenario;
  defender: SideScenario;
  names: ScenarioNames;
};

/** The draft with its defaults resolved against the board and the bot's options. */
export function scenarioOf(
  draft: OddsDraft,
  options: (CombatOddsSideOptions | null)[],
  tile: Tile | undefined,
  systemName: string,
  playerFor: PlayerFor,
): Scenario {
  const names: ScenarioNames = {};
  const pdsPlanet = draft.scope === "SPACE" ? null : draft.planet;
  const side = (key: SideKey, index: number): SideScenario => {
    const source = draft[key];
    const offered = options[index];
    for (const unit of offered?.units ?? []) names[unit.asyncId] = unit.name;
    for (const tech of offered?.techs ?? []) names[tech.id] = tech.name;
    for (const play of offered?.switches ?? []) names[play.token] = play.label;
    const researched =
      offered?.techs.filter((t) => t.researched).map((t) => t.id) ?? [];
    const switches = offered
      ? source.switches.filter((token) =>
          offered.switches.some((s) => s.token === token),
        )
      : source.switches;
    return {
      faction: source.faction,
      units: source.units
        .filter((unit) => unit.count > 0 && inScope(unit, draft.scope))
        .map((unit) => {
          names[unit.asyncId] ??= unit.name;
          return {
            asyncId: unit.asyncId,
            name: names[unit.asyncId],
            count: unit.count,
            damaged: unit.sustains ? Math.min(unit.damaged, unit.count) : 0,
          };
        }),
      pds:
        source.pds ??
        (tile && Object.keys(tile.planets).length > 0
          ? boardPds(tile, pdsPlanet, source.faction, playerFor)
          : 0),
      techs: [...(source.techs ?? researched)].sort(),
      researched: source.techs === null,
      switches: [...switches].sort(),
    };
  };
  return {
    position: draft.position,
    systemName,
    planet: draft.scope === "SPACE" ? null : draft.planet,
    scope: draft.scope,
    attacker: side("attacker", 0),
    defender: side("defender", 1),
    names,
  };
}

/** "Space combat in Jord", "Ground combat on Jord", "Space combat and invasion of Jord". */
export function battleName(scenario: Scenario): string {
  const planet = scenario.planet
    ? planetName(scenario.planet)
    : scenario.systemName;
  if (scenario.scope === "GROUND") return `Ground combat on ${planet}`;
  if (scenario.scope === "CAMPAIGN")
    return `Space combat and invasion of ${planet}`;
  return `Space combat in ${scenario.systemName}`;
}

/** Whether two scenarios are the same fight in the same place, whoever brings what. */
export const sameBattle = (a: Scenario, b: Scenario) =>
  a.position === b.position && a.scope === b.scope && a.planet === b.planet;

/** One way a scenario differs from another, owned by a side when it is about one. */
export type Change = {
  side: SideKey | null;
  /** The faction the change is about, to colour it. */
  faction: string | null;
  sign: "+" | "−" | "~";
  text: string;
};

export type Comparison = {
  sameBattle: boolean;
  swapped: boolean;
  changes: Change[];
};

type FactionName = (faction: string) => string;

function sideChanges(
  side: SideKey,
  from: SideScenario,
  to: SideScenario,
  names: ScenarioNames,
  factionName: FactionName,
): Change[] {
  const changes: Change[] = [];
  const add = (sign: Change["sign"], text: string) =>
    changes.push({ side, faction: to.faction, sign, text });
  const name = (id: string) => names[id] ?? id;

  if (from.faction !== to.faction) {
    add("~", `${factionName(from.faction)} → ${factionName(to.faction)}`);
    return changes;
  }

  const before = new Map(from.units.map((u) => [u.asyncId, u]));
  const after = new Map(to.units.map((u) => [u.asyncId, u]));
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(id);
    const b = after.get(id);
    const unitName = b?.name ?? a?.name ?? name(id);
    const delta = (b?.count ?? 0) - (a?.count ?? 0);
    if (delta > 0) add("+", `${delta} ${unitName}`);
    if (delta < 0) add("−", `${-delta} ${unitName}`);
    const damaged = (b?.damaged ?? 0) - (a?.damaged ?? 0);
    if (damaged > 0) add("~", `${damaged} ${unitName} damaged`);
    if (damaged < 0) add("~", `${-damaged} ${unitName} repaired`);
  }
  if (from.pds !== to.pds) {
    add(to.pds > from.pds ? "+" : "−", `${Math.abs(to.pds - from.pds)} PDS`);
  }

  const techsBefore = new Set(from.techs);
  const techsAfter = new Set(to.techs);
  for (const id of to.techs) if (!techsBefore.has(id)) add("+", name(id));
  for (const id of from.techs) if (!techsAfter.has(id)) add("−", name(id));

  const playsBefore = new Set(from.switches);
  const playsAfter = new Set(to.switches);
  for (const token of to.switches)
    if (!playsBefore.has(token)) add("+", name(token));
  for (const token of from.switches)
    if (!playsAfter.has(token)) add("−", name(token));
  return changes;
}

/**
 * What it takes to turn `from` into `to`. Swapped sides read as one change,
 * and each side is then compared with itself under its new role.
 */
export function compareScenarios(
  from: Scenario,
  to: Scenario,
  factionName: FactionName,
): Comparison {
  const names = { ...from.names, ...to.names };
  if (!sameBattle(from, to)) {
    return {
      sameBattle: false,
      swapped: false,
      changes: [{ side: null, faction: null, sign: "~", text: battleName(to) }],
    };
  }
  const swapped =
    from.attacker.faction !== to.attacker.faction &&
    from.attacker.faction === to.defender.faction &&
    from.defender.faction === to.attacker.faction;
  const changes: Change[] = swapped
    ? [{ side: null, faction: null, sign: "~", text: "Sides swapped" }]
    : [];
  for (const side of SIDES) {
    const source = swapped
      ? side === "attacker"
        ? "defender"
        : "attacker"
      : side;
    changes.push(
      ...sideChanges(side, from[source], to[side], names, factionName),
    );
  }
  return { sameBattle: true, swapped, changes };
}

/** A side's force in a line: "2 Carrier II · 1 Destroyer (1 damaged) · 1 PDS". */
export function forceLine(side: SideScenario): string {
  const parts = side.units.map(
    (u) =>
      `${u.count} ${u.name}${u.damaged > 0 ? ` (${u.damaged} damaged)` : ""}`,
  );
  if (side.pds > 0) parts.push(`${side.pds} PDS`);
  return parts.length > 0 ? parts.join(" · ") : "nothing";
}

/** A faction's share of a result, from whichever side it fought on. */
export function winsFor(
  scenario: Scenario,
  result: CombatOddsResult | null,
  faction: string,
): number | null {
  if (!result) return null;
  if (scenario.attacker.faction === faction) return result.attackerWins;
  if (scenario.defender.faction === faction) return result.defenderWins;
  return null;
}
