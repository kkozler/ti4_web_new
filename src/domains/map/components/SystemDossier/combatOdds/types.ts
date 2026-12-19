/** Wire types of the bot's `POST /game/{gameName}/combat-odds` endpoint. */

export type CombatOddsScope = "SPACE" | "GROUND" | "CAMPAIGN";

/** One side's forces, keyed by unit asyncId. `damaged` counts units that have already sustained damage. */
export type CombatOddsSide = {
  faction: string;
  units: Record<string, number>;
  damaged: Record<string, number>;
};

export type CombatOddsRequest = {
  position: string;
  planet: string | null;
  scope: CombatOddsScope;
  attacker: CombatOddsSide;
  defender: CombatOddsSide;
  /** Tokens of the requester's own switches that are on. */
  toggles: string[];
  /** Tokens of the opponent assumptions that are on. */
  assumptions: string[];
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

export type CombatOddsToggle = {
  token: string;
  label: string;
  description: string;
  on: boolean;
};

export type CombatOddsResponse = {
  result: CombatOddsResult;
  /** The same battle without the switches, when the bot ran one to compare against. */
  baseline: CombatOddsResult | null;
  toggles: CombatOddsToggle[];
  assumptions: CombatOddsToggle[];
  /** Requested tokens the bot could not apply to this battle. */
  dropped: string[];
  /** Effects each side brings that the simulation models without a switch. */
  modelled: { attacker: string[]; defender: string[] };
};
