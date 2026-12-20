import type { CSSProperties } from "react";
import cx from "clsx";
import {
  IconAnchor,
  IconArrowBackUp,
  IconPin,
  IconPinFilled,
} from "@tabler/icons-react";
import { Button } from "@/ds";
import { FactionIcon } from "@/shared/ui/FactionIcon";
import { formatStat } from "@/domains/map/components/SystemDossier/fleetMath";
import type { FactionHelpers } from "@/domains/map/components/SystemDossier/useFactionHelpers";
import { points, type RunView } from "./bench";
import { ChangeList } from "./ChangeList";
import { SIDES, type SideKey } from "./draft";
import { SIDE_LABELS, percent } from "./labels";
import type { LedgerActions } from "./RunLedger";
import { battleName, forceLine, type Scenario } from "./scenario";
import { ShareBar } from "./ShareBar";
import styles from "./RunDetail.module.css";

function Share({
  sideKey,
  scenario,
  wins,
  survivors,
  helpers,
}: {
  sideKey: SideKey;
  scenario: Scenario;
  wins: number;
  survivors: number;
  helpers: FactionHelpers;
}) {
  const faction = scenario[sideKey].faction;
  const name = helpers.displayName(faction);
  return (
    <div className={cx(styles.share, styles[sideKey])}>
      <span className={styles.who}>
        <FactionIcon faction={faction} w={16} h={16} />
        <span className={styles.name}>{name}</span>
        <span className={styles.role}>{SIDE_LABELS[sideKey]}</span>
      </span>
      <span className={styles.value}>
        {percent(wins)}
        <span className={styles.srOnly}> {name} wins</span>
      </span>
      <span className={styles.sub}>{formatStat(survivors)} units survive</span>
    </div>
  );
}

/**
 * The selected run in full: the three shares, the same battle with every play
 * off, how it compares with the reference, and the setup it ran, so an old
 * run reads on its own without loading it.
 */
export function RunDetail({
  view,
  reference,
  faction,
  otherBattle,
  stale,
  helpers,
  actions,
}: {
  view: RunView;
  reference: RunView | null;
  /** The faction the deltas are about. */
  faction: string;
  /** Whether the run is about another battle than the one set up. */
  otherBattle: boolean;
  /** Whether the setup has moved on from this run. */
  stale: boolean;
  helpers: FactionHelpers;
  actions: LedgerActions;
}) {
  const { run } = view;
  const { scenario, response } = run;
  const { result, baseline } = response;
  const factionName = helpers.displayName(faction);
  const attacker = helpers.displayName(scenario.attacker.faction);
  const defender = helpers.displayName(scenario.defender.faction);
  const dropped = SIDES.flatMap((side) =>
    response.dropped[side].map(
      (token) =>
        `${scenario.names[token] ?? token} (${helpers.displayName(scenario[side].faction)})`,
    ),
  );

  return (
    <section
      className={cx(styles.detail, stale && styles.stale)}
      aria-label={`Run ${run.id}`}
      style={
        {
          "--a": helpers.rgb(scenario.attacker.faction),
          "--d": helpers.rgb(scenario.defender.faction),
        } as CSSProperties
      }
    >
      <header className={styles.head}>
        <span className={styles.runId}>#{run.id}</span>
        <span className={styles.caption}>{battleName(scenario)}</span>
        {view.isReference && <span className={styles.tag}>Reference</span>}
        {otherBattle && <span className={styles.tag}>Other battle</span>}
        {view.matchesSetup ? (
          <span className={styles.tag} data-tone="ok">
            Matches setup
          </span>
        ) : (
          stale && (
            <span className={styles.tag} data-tone="warn">
              Setup changed
            </span>
          )
        )}
        <span className={styles.iterations}>
          {result.iterations.toLocaleString()} battles
        </span>
      </header>

      <div className={styles.shares}>
        <Share
          sideKey="attacker"
          scenario={scenario}
          wins={result.attackerWins}
          survivors={result.expectedAttackerSurvivors}
          helpers={helpers}
        />
        <div className={styles.draw}>
          <span className={styles.role}>Draw</span>
          <span className={styles.drawValue}>{percent(result.draws)}</span>
        </div>
        <Share
          sideKey="defender"
          scenario={scenario}
          wins={result.defenderWins}
          survivors={result.expectedDefenderSurvivors}
          helpers={helpers}
        />
      </div>

      <div
        className={styles.bars}
        role="img"
        aria-label={`${attacker} wins ${percent(result.attackerWins)}, draw ${percent(result.draws)}, ${defender} wins ${percent(result.defenderWins)}${baseline ? `. Without plays ${attacker} wins ${percent(baseline.attackerWins)}` : ""}`}
      >
        <ShareBar result={result} baseline={baseline} size="lg" />
        {baseline && (
          <span className={styles.baseline}>
            <span className={styles.tickKey} aria-hidden />
            without plays {percent(baseline.attackerWins)} ·{" "}
            {percent(baseline.draws)} · {percent(baseline.defenderWins)}
          </span>
        )}
      </div>

      <dl className={styles.facts}>
        <div>
          <dt>Plays</dt>
          <dd>
            {view.playsDelta !== null ? (
              <>
                <b data-trend={Math.sign(Math.round(view.playsDelta * 100))}>
                  {points(view.playsDelta)} pts
                </b>{" "}
                for {factionName}
              </>
            ) : (
              <span className={styles.muted}>
                {baseline ? "not comparable" : "none on"}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt>Against #{reference?.run.id ?? "–"}</dt>
          <dd>
            {view.isReference ? (
              <span className={styles.muted}>this is the reference</span>
            ) : view.delta !== null ? (
              <>
                <b data-trend={Math.sign(Math.round(view.delta * 100))}>
                  {points(view.delta)} pts
                </b>{" "}
                for {factionName}
              </>
            ) : (
              <span className={styles.muted}>not comparable</span>
            )}
          </dd>
        </div>
        {scenario.scope !== "SPACE" && result.planetTaken !== null && (
          <div>
            <dt>Planet taken</dt>
            <dd>
              <b>{percent(result.planetTaken)}</b>
            </dd>
          </div>
        )}
      </dl>

      {view.comparison?.sameBattle && view.comparison.changes.length > 0 && (
        <div className={styles.block}>
          <span className={styles.blockTitle}>
            Differs from #{reference?.run.id}
          </span>
          <ChangeList changes={view.comparison.changes} helpers={helpers} />
        </div>
      )}

      <div className={styles.block}>
        <span className={styles.blockTitle}>Setup</span>
        {SIDES.map((side) => {
          const s = scenario[side];
          const plays = s.switches.map(
            (token) => scenario.names[token] ?? token,
          );
          return (
            <p key={side} className={styles.force}>
              <FactionIcon faction={s.faction} w={14} h={14} />
              <span>
                <b>{helpers.displayName(s.faction)}</b> {forceLine(s)}
                {plays.length > 0 && (
                  <span className={styles.muted}>
                    {" "}
                    · plays {plays.join(", ")}
                  </span>
                )}
                {!s.researched && (
                  <span className={styles.muted}> · custom technologies</span>
                )}
              </span>
            </p>
          );
        })}
      </div>

      <details className={styles.modelled}>
        <summary>What the simulation includes</summary>
        <div className={styles.modelledBody}>
          {SIDES.filter((side) => response.modelled[side].length > 0).map(
            (side) => (
              <p key={side}>
                <b>{helpers.displayName(scenario[side].faction)}</b>{" "}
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
            Unit stats, the technologies chosen here, unlocked leaders, relics
            and declared modifiers are included. Some abilities the bot resolves
            through its own buttons are left out, and nobody retreats.
          </p>
        </div>
      </details>

      <div className={styles.buttons}>
        <Button
          size="xs"
          variant="default"
          leftSection={<IconArrowBackUp size={13} />}
          onClick={() => actions.load(run.id)}
          disabled={view.matchesSetup}
        >
          Load setup
        </Button>
        <Button
          size="xs"
          variant="subtle"
          leftSection={
            run.pinned ? <IconPinFilled size={13} /> : <IconPin size={13} />
          }
          onClick={() => actions.togglePin(run.id)}
          aria-pressed={run.pinned}
        >
          {run.pinned ? "Pinned" : "Pin"}
        </Button>
        {!view.isReference && (
          <Button
            size="xs"
            variant="subtle"
            leftSection={<IconAnchor size={13} />}
            onClick={() => actions.setReference(run.id)}
          >
            Make reference
          </Button>
        )}
      </div>
    </section>
  );
}
