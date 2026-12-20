/** Wire types of the bot's `POST /game/{gameName}/combat-odds` and `.../combat-odds/options` endpoints. */

export type CombatOddsScope = "SPACE" | "GROUND" | "CAMPAIGN";

export type PerSide<T> = { attacker: T; defender: T };

/**
 * One side of the combat. `units` and `damaged` are keyed by unit asyncId.
 * `techs` null means the side's researched technologies; `pds` null means
 * the PDS the side has in the system on the board.
 */
export type CombatOddsSide = {
  faction: string;
  units: Record<string, number>;
  damaged: Record<string, number>;
  techs: string[] | null;
  pds: number | null;
  /** Tokens of the side's switches that are on. */
  switches: string[];
};

export type CombatOddsRequest = {
  position: string;
  planet: string | null;
  scope: CombatOddsScope;
  attacker: CombatOddsSide;
  defender: CombatOddsSide;
};

export type CombatOddsResult = {
  attackerWins: number;
  defenderWins: number;
  draws: number;
  expectedAttackerSurvivors: number;
  expectedDefenderSurvivors: number;
  planetTaken: number | null;
  iterations: number;
};

export type CombatOddsResponse = {
  result: CombatOddsResult;
  /** The same battle with every switch off, when any switch was on. */
  baseline: CombatOddsResult | null;
  /** Switch tokens the bot could not apply, per side. */
  dropped: PerSide<string[]>;
  /** Effects each side brings that the simulation models without a switch. */
  modelled: PerSide<string[]>;
};

export type CombatOddsTech = {
  id: string;
  name: string;
  /** Whether the player has it researched on the board. */
  researched: boolean;
  unitUpgrade: boolean;
};

export type CombatOddsSwitchKind =
  | "ACTION_CARD"
  | "PROMISSORY_NOTE"
  | "LEADER"
  | "TECHNOLOGY"
  | "FACTION_ABILITY"
  | "TACTIC"
  | "OTHER";

export type CombatOddsSwitch = {
  token: string;
  label: string;
  kind: CombatOddsSwitchKind;
  description: string;
};

/** A unit type the side owns once the scenario's technologies apply. */
export type CombatOddsUnit = {
  asyncId: string;
  name: string;
  sustains: boolean;
};

export type CombatOddsSideOptions = {
  units: CombatOddsUnit[];
  techs: CombatOddsTech[];
  switches: CombatOddsSwitch[];
};

export type CombatOddsOptions = { sides: PerSide<CombatOddsSideOptions> };
