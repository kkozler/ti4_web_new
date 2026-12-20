import type { CSSProperties } from "react";
import cx from "clsx";
import { FactionIcon } from "@/shared/ui/FactionIcon";
import { formatStat } from "@/domains/map/components/SystemDossier/fleetMath";
import type { FactionHelpers } from "@/domains/map/components/SystemDossier/useFactionHelpers";
import { SIDES, type OddsDraft, type SideKey } from "./draft";
import { SIDE_LABELS, percent } from "./labels";
import type { CombatOddsResponse, CombatOddsResult } from "./types";
import styles from "./OddsResult.module.css";

/** Percentage points between two shares, signed: "+8", "−3", "±0". */
function pointsBetween(now: number, before: number): string {
  const points = Math.round((now - before) * 100);
  if (points === 0) return "±0";
  return points > 0 ? `+${points}` : `−${Math.abs(points)}`;
}

/** Attacker, draw and defender shares side by side, in the sides' colours. */
function ShareBar({
  result,
  thin = false,
}: {
  result: CombatOddsResult;
  thin?: boolean;
}) {
  return (
    <div className={cx(styles.bar, thin && styles.barThin)} aria-hidden>
      <span
        className={styles.barAttacker}
        style={{ width: `${result.attackerWins * 100}%` }}
      />
      <span
        className={styles.barDraw}
        style={{ width: `${result.draws * 100}%` }}
      />
      <span
        className={styles.barDefender}
        style={{ width: `${result.defenderWins * 100}%` }}
      />
    </div>
  );
}

function SideShare({
  sideKey,
  faction,
  wins,
  baselineWins,
  survivors,
  helpers,
}: {
  sideKey: SideKey;
  faction: string;
  wins: number;
  baselineWins: number | null;
  survivors: number;
  helpers: FactionHelpers;
}) {
  const name = helpers.displayName(faction);
  return (
    <div className={cx(styles.share, styles[sideKey])}>
      <span className={styles.role}>{SIDE_LABELS[sideKey]}</span>
      <span className={styles.who}>
        <FactionIcon faction={faction} w={16} h={16} />
        <span className={styles.name}>{name}</span>
      </span>
      <span className={styles.value}>
        {percent(wins)}
        <span className={styles.srOnly}> {name} wins</span>
      </span>
      {baselineWins !== null && (
        <span
          className={styles.delta}
          title={`${percent(baselineWins)} without plays`}
        >
          {pointsBetween(wins, baselineWins)} vs no plays
        </span>
      )}
      <span className={styles.survivors}>
        {formatStat(survivors)} units survive
      </span>
    </div>
  );
}

/**
 * The odds of the last calculation: who wins how often, how the plays moved
 * that against the same battle with every play off, and what survives.
 */
export function OddsResult({
  response,
  draft,
  helpers,
  switchLabel,
  caption,
  stale,
}: {
  response: CombatOddsResponse;
  /** The setup the odds were calculated for. */
  draft: OddsDraft;
  helpers: FactionHelpers;
  /** A switch token's label, for the plays the bot could not apply. */
  switchLabel: (side: SideKey, token: string) => string;
  /** Names the battle the odds are for. */
  caption: string;
  stale: boolean;
}) {
  const { result, baseline } = response;
  const attackerName = helpers.displayName(draft.attacker.faction);
  const defenderName = helpers.displayName(draft.defender.faction);
  return (
    <section
      className={cx(styles.result, stale && styles.stale)}
      aria-label="Combat odds"
      style={
        {
          "--a": helpers.rgb(draft.attacker.faction),
          "--d": helpers.rgb(draft.defender.faction),
        } as CSSProperties
      }
    >
      <p className={styles.caption}>{caption}</p>
      <div className={styles.shares}>
        <SideShare
          sideKey="attacker"
          faction={draft.attacker.faction}
          wins={result.attackerWins}
          baselineWins={baseline?.attackerWins ?? null}
          survivors={result.expectedAttackerSurvivors}
          helpers={helpers}
        />
        <div className={styles.draw}>
          <span className={styles.role}>Draw</span>
          <span className={styles.value}>{percent(result.draws)}</span>
        </div>
        <SideShare
          sideKey="defender"
          faction={draft.defender.faction}
          wins={result.defenderWins}
          baselineWins={baseline?.defenderWins ?? null}
          survivors={result.expectedDefenderSurvivors}
          helpers={helpers}
        />
      </div>

      <div
        className={styles.bars}
        role="img"
        aria-label={`${attackerName} wins ${percent(result.attackerWins)}, draw ${percent(result.draws)}, ${defenderName} wins ${percent(result.defenderWins)}`}
      >
        <ShareBar result={result} />
      </div>
      {baseline && (
        <div
          className={styles.baseline}
          role="img"
          aria-label={`Without plays: ${attackerName} wins ${percent(baseline.attackerWins)}, draw ${percent(baseline.draws)}, ${defenderName} wins ${percent(baseline.defenderWins)}`}
        >
          <span className={styles.baselineLabel}>Without plays</span>
          <ShareBar result={baseline} thin />
          <span className={styles.baselineValues}>
            {percent(baseline.attackerWins)} · {percent(baseline.draws)} ·{" "}
            {percent(baseline.defenderWins)}
          </span>
        </div>
      )}

      {draft.scope !== "SPACE" && result.planetTaken !== null && (
        <dl className={styles.stats}>
          <div>
            <dt>Planet taken</dt>
            <dd>{percent(result.planetTaken)}</dd>
          </div>
        </dl>
      )}

      <Modelled
        response={response}
        draft={draft}
        helpers={helpers}
        switchLabel={switchLabel}
      />
    </section>
  );
}

function Modelled({
  response,
  draft,
  helpers,
  switchLabel,
}: {
  response: CombatOddsResponse;
  draft: OddsDraft;
  helpers: FactionHelpers;
  switchLabel: (side: SideKey, token: string) => string;
}) {
  const dropped = SIDES.flatMap((side) =>
    response.dropped[side].map(
      (token) =>
        `${switchLabel(side, token)} (${helpers.displayName(draft[side].faction)})`,
    ),
  );
  return (
    <details className={styles.modelled}>
      <summary>What the simulation includes</summary>
      <div className={styles.modelledBody}>
        {SIDES.filter((side) => response.modelled[side].length > 0).map(
          (side) => (
            <p key={side}>
              <b>{helpers.displayName(draft[side].faction)}</b>{" "}
              {response.modelled[side].join(", ")}
            </p>
          ),
        )}
        {dropped.length > 0 && (
          <p className={styles.dropped}>
            <b>Not applied</b> {dropped.join(", ")}
          </p>
        )}
        <p>
          Unit stats, the technologies chosen here, unlocked leaders, relics and
          declared modifiers are included. Some abilities the bot resolves
          through its own buttons are left out, and nobody retreats.
        </p>
      </div>
    </details>
  );
}
