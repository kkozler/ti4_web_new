import { cdnImage } from "@/entities/data/cdnImage";
import type { PlayerData } from "@/entities/data/types";
import { inScope, type OddsSideDraft } from "./draft";
import { addableUnits, type OddsUnit } from "./prefill";
import type {
  CombatOddsScope,
  CombatOddsSideOptions,
  CombatOddsSwitchKind,
} from "./types";

/** Unit types in the order a player sets them out: big ships first, ground forces last. */
const UNIT_ORDER = ["fs", "ws", "dn", "cv", "ca", "dd", "ff", "mf", "gf"];

const orderOf = (asyncId: string) => {
  const index = UNIT_ORDER.indexOf(asyncId);
  return index === -1 ? UNIT_ORDER.length : index;
};

export const MAX_COUNT = 99;

/** A unit's plastic in the player's colour. */
export const unitImage = (colorAlias: string, asyncId: string) =>
  cdnImage(`/units/${colorAlias}_${asyncId}.png`);

/**
 * Every unit type a side can field in the scope's combat: the ones in the
 * fight and the ones still in reserve at count 0, named after the side's
 * technologies, in a fixed order so a tile never moves when its count does.
 */
export function fleetUnits(
  side: OddsSideDraft,
  scope: CombatOddsScope,
  player: PlayerData | undefined,
  options: CombatOddsSideOptions | null,
): OddsUnit[] {
  const offered = new Map(
    (options?.units ?? []).map((unit) => [unit.asyncId, unit]),
  );
  const asOffered = (unit: OddsUnit): OddsUnit => {
    const match = offered.get(unit.asyncId);
    return match
      ? { ...unit, name: match.name, sustains: match.sustains }
      : unit;
  };
  return [...side.units, ...addableUnits(player, side.units)]
    .filter((unit) => inScope(unit, scope))
    .map(asOffered)
    .sort((a, b) => orderOf(a.asyncId) - orderOf(b.asyncId));
}

/** The side with one unit type set to a new count and damage, adding the type when it is new. */
export function withUnit(side: OddsSideDraft, next: OddsUnit): OddsSideDraft {
  const count = Math.max(0, Math.min(next.count, MAX_COUNT));
  const unit = { ...next, count, damaged: Math.min(next.damaged, count) };
  const present = side.units.some((u) => u.asyncId === unit.asyncId);
  return {
    ...side,
    units: present
      ? side.units.map((u) => (u.asyncId === unit.asyncId ? unit : u))
      : [...side.units, unit],
  };
}

export const fightingCount = (units: OddsUnit[]) =>
  units.reduce((sum, unit) => sum + unit.count, 0);

/**
 * A player colour triplet ("r g b") that reads on the dark table: a colour
 * too dark to see against the deck, such as black, is lifted toward white.
 */
export function visibleTriplet(triplet: string): string {
  const channels = triplet.split(" ").map(Number);
  if (channels.length !== 3 || channels.some(Number.isNaN)) return triplet;
  const luminance =
    (0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]) / 255;
  if (luminance >= 0.22) return triplet;
  const lift = 0.5 - luminance;
  return channels
    .map((channel) => Math.round(channel + (255 - channel) * lift))
    .join(" ");
}

/** The order play groups are laid out in, with their headings and card colour. */
export const PLAY_KINDS: {
  kind: CombatOddsSwitchKind;
  heading: string;
  signal: string;
}[] = [
  { kind: "ACTION_CARD", heading: "Action cards", signal: "--ds-sig-war" },
  {
    kind: "PROMISSORY_NOTE",
    heading: "Promissory notes",
    signal: "--ds-sig-pn",
  },
  { kind: "LEADER", heading: "Leaders", signal: "--ds-sig-relic" },
  { kind: "TECHNOLOGY", heading: "Technologies", signal: "--ds-sig-prop" },
  {
    kind: "FACTION_ABILITY",
    heading: "Faction abilities",
    signal: "--ds-sig-ability",
  },
  { kind: "TACTIC", heading: "Tactics", signal: "--ds-sig-custodians" },
  { kind: "OTHER", heading: "Other", signal: "--ds-sig-custodians" },
];

export const kindOf = (kind: CombatOddsSwitchKind) =>
  PLAY_KINDS.find((entry) => entry.kind === kind) ??
  PLAY_KINDS[PLAY_KINDS.length - 1];
