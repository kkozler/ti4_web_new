import cx from "clsx";
import { useParams } from "react-router-dom";
import { Tooltip } from "@/ds";
import { IconPercentage } from "@tabler/icons-react";
import { FactionIcon } from "@/shared/ui/FactionIcon";
import type { Tile } from "@/entities/game/types";
import { filterPlayersWithAssignedFaction } from "@/entities/game/playerUtils";
import { useGameData } from "@/state/useGameContext";
import { useAppStore } from "@/state/appStore";
import { draftForMatchup } from "@/domains/odds/draft";
import { useOddsStore } from "@/domains/odds/oddsStore";
import { systemScopes, type CombatOddsMatchup } from "@/domains/odds/prefill";
import {
  useCanRunOdds,
  useViewerFaction,
} from "@/domains/odds/useViewerFaction";
import { factionsInSystem } from "./battleCalcLink";
import type { FactionHelpers } from "./useFactionHelpers";
import styles from "./SystemDossier.module.css";

/** Opens the Odds tab set up on a fight, for a player seated in the game. */
function useOpenOdds(helpers: FactionHelpers) {
  const { mapid } = useParams<{ mapid: string }>();
  const gameData = useGameData();
  const gameId = gameData?.gameName ?? mapid;
  const canRun = useCanRunOdds(gameId);
  const openOdds = useOddsStore((state) => state.openOdds);
  if (!canRun || !gameId) return null;
  return (matchup: CombatOddsMatchup) =>
    openOdds(
      gameId,
      draftForMatchup(matchup, gameData?.tiles, helpers.playerFor),
    );
}

/**
 * Sends a fight to the Odds tab, prefilled from the board. `variant` matches
 * the neighbour it sits next to: the quiet icon link of a band or row, or a
 * footer button.
 */
export function OddsLink({
  matchup,
  helpers,
  variant = "icon",
  className,
}: {
  matchup: CombatOddsMatchup | null;
  helpers: FactionHelpers;
  variant?: "icon" | "button";
  className?: string;
}) {
  const open = useOpenOdds(helpers);
  if (!matchup || !open) return null;

  const attacker = helpers.displayName(matchup.attacker);
  const defender = helpers.displayName(matchup.defender);
  const title = `Set up ${attacker} attacking ${defender} in the Odds tab`;

  return variant === "icon" ? (
    <Tooltip label={title} multiline maw={260}>
      <button
        type="button"
        className={cx(styles.calcLink, className)}
        aria-label={title}
        onClick={() => open(matchup)}
      >
        <IconPercentage size={14} aria-hidden />
      </button>
    </Tooltip>
  ) : (
    <button
      type="button"
      className={cx(styles.btn, className)}
      title={title}
      onClick={() => open(matchup)}
    >
      <IconPercentage size={13} aria-hidden />
      Odds
      <FactionIcon faction={matchup.attacker} w={14} h={14} />
      <span className={styles.versus}>vs</span>
      <FactionIcon faction={matchup.defender} w={14} h={14} />
    </button>
  );
}

/**
 * Sends a system with no fight in it to the Odds tab: the viewer, or the
 * picked attacker, against whoever else is there, else the system's
 * controller, else the next player.
 */
export function SystemOddsLink({
  tile,
  helpers,
  attacker: systemAttacker,
}: {
  tile: Tile;
  helpers: FactionHelpers;
  attacker: string | null;
}) {
  const open = useOpenOdds(helpers);
  const viewer = useViewerFaction();
  const gameData = useGameData();
  const picks = useAppStore((state) => state.battleAttackers);
  const present = factionsInSystem(tile);
  const pickedOrSystem = picks[0]?.faction ?? systemAttacker;
  if (!open) return null;
  if (pickedOrSystem && present.some((f) => f !== pickedOrSystem)) return null;

  const players = filterPlayersWithAssignedFaction(gameData?.playerData ?? []);
  const attacker = pickedOrSystem ?? viewer ?? players[0]?.faction;
  const seated = (faction: string | undefined) =>
    !!faction &&
    faction !== attacker &&
    players.some((p) => p.faction === faction);
  const defender =
    present.find(seated) ??
    (seated(tile.controlledBy) ? tile.controlledBy : undefined) ??
    players.find((p) => seated(p.faction))?.faction;
  if (!attacker || !defender) return null;

  const title = `Set up ${helpers.displayName(attacker)} attacking ${helpers.displayName(defender)} in ${tile.position} in the Odds tab`;
  return (
    <button
      type="button"
      className={styles.btn}
      title={title}
      onClick={() =>
        open({
          position: tile.position,
          planet: null,
          attacker,
          defender,
          picks: picks.length > 0 ? picks : null,
          scopes: systemScopes(tile),
        })
      }
    >
      <IconPercentage size={13} aria-hidden />
      Odds
      <FactionIcon faction={attacker} w={14} h={14} />
      <span className={styles.versus}>vs</span>
      <FactionIcon faction={defender} w={14} h={14} />
    </button>
  );
}
