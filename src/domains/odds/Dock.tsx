import type { CSSProperties, ReactNode } from "react";
import { IconListNumbers, IconPercentage } from "@tabler/icons-react";
import { Button, Loader } from "@/ds";
import { FactionIcon } from "@/shared/ui/FactionIcon";
import type { FactionHelpers } from "@/domains/map/components/SystemDossier/useFactionHelpers";
import { ChangeList } from "./ChangeList";
import { SIDES } from "./draft";
import { percent } from "./labels";
import type { Run } from "./runStore";
import { battleName, forceLine, type Change, type Scenario } from "./scenario";
import { ShareBar } from "./ShareBar";
import styles from "./Dock.module.css";

const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform);
export const CALCULATE_KEYS = isMac ? "⌘ ↵" : "Ctrl ↵";
const hasKeyboard =
  typeof window !== "undefined" &&
  window.matchMedia?.("(pointer: fine)").matches;
/** The shortcut in brackets after a mention of Calculate, where there is a keyboard to press it on. */
export const CALCULATE_HINT = hasKeyboard ? ` (${CALCULATE_KEYS})` : "";

export type DockStatus =
  | { kind: "note"; text: string }
  | { kind: "busy"; text: string }
  | { kind: "fresh"; run: Run }
  | { kind: "changed"; run: Run; changes: Change[] };

/**
 * The scenario in one sentence, what the next calculation would change, and
 * the button that runs it. It stays at the top of the tab while the player
 * scrolls the sides and the ledger, so an edit and its odds are never a
 * scroll apart.
 */
export function Dock({
  scenario,
  ready,
  status,
  headline,
  headlineStale,
  calculating,
  canCalculate,
  runCount,
  helpers,
  announce,
  onCalculate,
  onJump,
}: {
  scenario: Scenario | null;
  ready: boolean;
  status: DockStatus;
  /** The run whose odds the dock shows. */
  headline: Run | null;
  headlineStale: boolean;
  calculating: boolean;
  canCalculate: boolean;
  runCount: number;
  helpers: FactionHelpers;
  announce: string | null;
  onCalculate: () => void;
  /** Scrolls the runs into view, for layouts that put them under the sides. */
  onJump: () => void;
}) {
  const result = headline?.response.result;
  return (
    <div className={styles.dock} data-dock>
      <p className={styles.sentence}>
        {scenario && ready ? (
          <>
            {SIDES.map((side, index) => {
              const s = scenario[side];
              return (
                <Force key={side} faction={s.faction} helpers={helpers}>
                  {index === 1 && <span className={styles.vs}>vs</span>}
                  <FactionIcon faction={s.faction} w={16} h={16} />
                  <b>{helpers.displayName(s.faction)}</b>
                  <span className={styles.units}>{forceLine(s)}</span>
                  {s.switches.length > 0 && (
                    <span className={styles.plays}>
                      +{s.switches.length}{" "}
                      {s.switches.length === 1 ? "play" : "plays"}
                    </span>
                  )}
                </Force>
              );
            })}
            <span className={styles.where}>{battleName(scenario)}</span>
          </>
        ) : (
          <span className={styles.where}>No battle set up yet</span>
        )}
      </p>

      <div className={styles.status} aria-live="polite">
        <StatusLine status={status} helpers={helpers} />
        {announce && <span className={styles.srOnly}>{announce}</span>}
      </div>

      {headline && result && (
        <div
          className={styles.headline}
          data-stale={headlineStale || undefined}
          style={
            {
              "--a": helpers.rgb(headline.scenario.attacker.faction),
              "--d": helpers.rgb(headline.scenario.defender.faction),
            } as CSSProperties
          }
          title={headlineStale ? "Out of date: the setup changed" : undefined}
        >
          <span className={styles.headlineNumbers}>
            <span className={styles.big}>{percent(result.attackerWins)}</span>
            <span className={styles.small}>{percent(result.draws)}</span>
            <span className={styles.big}>{percent(result.defenderWins)}</span>
          </span>
          <ShareBar
            result={result}
            baseline={headline.response.baseline}
            size="sm"
          />
          <span className={styles.headlineMeta}>
            #{headline.id}
            {headlineStale && <b> out of date</b>}
          </span>
        </div>
      )}

      <div className={styles.go}>
        <Button
          leftSection={<IconPercentage size={15} />}
          onClick={onCalculate}
          loading={calculating}
          disabled={!canCalculate}
          aria-keyshortcuts="Control+Enter Meta+Enter"
        >
          {headline && !headlineStale ? "Run again" : "Calculate"}
          <kbd className={styles.kbd}>{CALCULATE_KEYS}</kbd>
        </Button>
        {runCount > 0 && (
          <button type="button" className={styles.jump} onClick={onJump}>
            <IconListNumbers size={13} aria-hidden />
            {runCount} {runCount === 1 ? "run" : "runs"}
          </button>
        )}
      </div>
    </div>
  );
}

function Force({
  faction,
  helpers,
  children,
}: {
  faction: string;
  helpers: FactionHelpers;
  children: ReactNode;
}) {
  return (
    <span
      className={styles.force}
      style={{ "--pc": helpers.rgb(faction) } as CSSProperties}
    >
      {children}
    </span>
  );
}

function StatusLine({
  status,
  helpers,
}: {
  status: DockStatus;
  helpers: FactionHelpers;
}) {
  if (status.kind === "note")
    return <span className={styles.note}>{status.text}</span>;
  if (status.kind === "busy")
    return (
      <span className={styles.note}>
        <Loader size={10} /> {status.text}
      </span>
    );
  if (status.kind === "fresh")
    return (
      <span className={styles.fresh}>
        <span className={styles.dot} data-tone="ok" aria-hidden />
        Calculated as #{status.run.id}. Change something to test a what-if.
      </span>
    );
  return (
    <span className={styles.changed}>
      <span className={styles.changedLabel}>
        <span className={styles.dot} data-tone="warn" aria-hidden />
        Since #{status.run.id}
      </span>
      <ChangeList changes={status.changes} helpers={helpers} limit={6} />
    </span>
  );
}
