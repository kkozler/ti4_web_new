import { useRef, type CSSProperties, type KeyboardEvent } from "react";
import cx from "clsx";
import {
  IconAnchor,
  IconArrowBackUp,
  IconArrowsExchange,
  IconPin,
  IconPinFilled,
  IconX,
} from "@tabler/icons-react";
import { Loader, Tooltip } from "@/ds";
import { FactionIcon } from "@/shared/ui/FactionIcon";
import type { FactionHelpers } from "@/domains/map/components/SystemDossier/useFactionHelpers";
import { points, type RunView } from "./bench";
import { ChangeList } from "./ChangeList";
import { percent } from "./labels";
import { battleName, type Change } from "./scenario";
import { ShareBar } from "./ShareBar";
import styles from "./RunLedger.module.css";

export type LedgerActions = {
  select: (id: number) => void;
  togglePin: (id: number) => void;
  setReference: (id: number) => void;
  load: (id: number) => void;
  remove: (id: number) => void;
};

function Delta({ value, title }: { value: number | null; title: string }) {
  if (value === null) return <span className={styles.deltaNone}>—</span>;
  const rounded = Math.round(value * 100);
  return (
    <span
      className={styles.delta}
      data-trend={rounded > 0 ? "up" : rounded < 0 ? "down" : undefined}
      title={title}
    >
      {points(value)}
    </span>
  );
}

function RowLabel({
  view,
  helpers,
}: {
  view: RunView;
  helpers: FactionHelpers;
}) {
  if (view.isReference) {
    return (
      <span className={styles.labelText}>
        <b>Reference</b>
        <span className={styles.muted}>{battleName(view.run.scenario)}</span>
      </span>
    );
  }
  const comparison = view.comparison;
  if (!comparison) {
    return (
      <span className={styles.labelText}>
        <span className={styles.muted}>{battleName(view.run.scenario)}</span>
      </span>
    );
  }
  if (!comparison.sameBattle) {
    return (
      <span className={styles.labelText}>
        <span className={styles.muted}>Other battle ·</span>{" "}
        {battleName(view.run.scenario)}
      </span>
    );
  }
  if (comparison.changes.length === 0) {
    return (
      <span className={styles.labelText}>
        <span className={styles.muted}>Same setup, run again</span>
      </span>
    );
  }
  return (
    <ChangeList
      changes={comparison.changes}
      helpers={helpers}
      limit={3}
      nowrap
    />
  );
}

const describe = (view: RunView, faction: string) =>
  [
    `Run ${view.run.id}`,
    view.isReference ? "reference" : null,
    view.run.pinned ? "pinned" : null,
    view.matchesSetup ? "matches the setup" : null,
    view.wins !== null ? `${faction} wins ${percent(view.wins)}` : null,
    view.delta !== null
      ? `${points(view.delta)} points against the reference`
      : null,
  ]
    .filter(Boolean)
    .join(", ");

/**
 * Every calculation as one row of a ledger, pinned runs on top. Each row says
 * how its setup differs from the reference run, and how far that moved the
 * viewpoint faction's odds. Arrow keys walk the rows; P pins, R makes a row
 * the reference, L loads its setup, Delete drops it.
 */
export function RunLedger({
  views,
  selectedId,
  pending,
  pendingChanges,
  faction,
  factions,
  helpers,
  actions,
  onFaction,
  onClear,
}: {
  views: RunView[];
  selectedId: number | null;
  pending: boolean;
  /** What the calculation under way changes from the run it is measured against. */
  pendingChanges: Change[];
  /** The faction whose odds the deltas are about. */
  faction: string;
  /** The factions the viewpoint can switch between. */
  factions: string[];
  helpers: FactionHelpers;
  actions: LedgerActions;
  onFaction: (faction: string) => void;
  onClear: () => void;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  const factionName = helpers.displayName(faction);
  const other = factions.find((f) => f !== faction);
  const hasHistory = views.some((view) => !view.run.pinned);
  const firstHistory = views.findIndex((view) => !view.run.pinned);

  const onKeyDown = (event: KeyboardEvent<HTMLOListElement>) => {
    const rows = [
      ...(listRef.current?.querySelectorAll<HTMLButtonElement>("[data-run]") ??
        []),
    ];
    const index = rows.findIndex((row) => row === document.activeElement);
    if (index < 0) return;
    const id = Number(rows[index].dataset.run);
    const move = (to: number) => {
      const target = rows[Math.max(0, Math.min(rows.length - 1, to))];
      target?.focus();
      if (target) actions.select(Number(target.dataset.run));
    };
    const key = event.key.toLowerCase();
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (key === "arrowdown") move(index + 1);
    else if (key === "arrowup") move(index - 1);
    else if (key === "home") move(0);
    else if (key === "end") move(rows.length - 1);
    else if (key === "p") actions.togglePin(id);
    else if (key === "r") actions.setReference(id);
    else if (key === "l") actions.load(id);
    else if (key === "delete" || key === "backspace") {
      actions.remove(id);
      requestAnimationFrame(() => {
        const left = [
          ...(listRef.current?.querySelectorAll<HTMLButtonElement>(
            "[data-run]",
          ) ?? []),
        ];
        left[Math.min(index, left.length - 1)]?.focus();
      });
    } else return;
    event.preventDefault();
  };

  return (
    <section className={styles.ledger} aria-label="Runs">
      <div className={styles.columns}>
        <span />
        <span>Run · against the reference</span>
        <span className={styles.odds}>Atk · Draw · Def</span>
        <span className={styles.colWins}>
          {other ? (
            <button
              type="button"
              className={styles.viewpoint}
              onClick={() => onFaction(other)}
              title={`Measure ${helpers.displayName(other)}'s odds instead`}
            >
              <FactionIcon faction={faction} w={12} h={12} />
              {factionName}
              <IconArrowsExchange size={11} aria-hidden />
            </button>
          ) : (
            <>
              <FactionIcon faction={faction} w={12} h={12} />
              {factionName}
            </>
          )}
        </span>
        <span className={styles.colDelta}>Δ ref</span>
        <span className={styles.colPlays}>Plays</span>
        <span />
      </div>

      <ol ref={listRef} className={styles.rows} onKeyDown={onKeyDown}>
        {pending && (
          <li className={cx(styles.row, styles.pendingRow)} aria-live="polite">
            <span className={styles.pin} />
            <span className={styles.label}>
              <span className={styles.runId}>
                <Loader size={10} />
              </span>
              {pendingChanges.length > 0 ? (
                <ChangeList
                  changes={pendingChanges}
                  helpers={helpers}
                  limit={3}
                  nowrap
                />
              ) : (
                <span className={styles.muted}>Simulating battles…</span>
              )}
            </span>
            <span className={styles.odds}>
              <span className={styles.skeleton} />
            </span>
          </li>
        )}
        {views.map((view, index) => {
          const { run } = view;
          const { result, baseline } = run.response;
          const selected = run.id === selectedId;
          return (
            <li
              key={run.id}
              className={cx(
                styles.row,
                selected && styles.selected,
                view.isReference && styles.reference,
                index === firstHistory && index > 0 && styles.historyStart,
              )}
              style={
                {
                  "--a": helpers.rgb(run.scenario.attacker.faction),
                  "--d": helpers.rgb(run.scenario.defender.faction),
                } as CSSProperties
              }
            >
              <Tooltip label={run.pinned ? "Unpin (P)" : "Pin (P)"}>
                <button
                  type="button"
                  tabIndex={-1}
                  className={cx(styles.icon, styles.pin)}
                  data-on={run.pinned || undefined}
                  aria-label={
                    run.pinned ? `Unpin run ${run.id}` : `Pin run ${run.id}`
                  }
                  aria-pressed={run.pinned}
                  onClick={() => actions.togglePin(run.id)}
                >
                  {run.pinned ? (
                    <IconPinFilled size={13} />
                  ) : (
                    <IconPin size={13} />
                  )}
                </button>
              </Tooltip>
              <span className={styles.label}>
                <button
                  type="button"
                  data-run={run.id}
                  className={styles.select}
                  aria-current={selected || undefined}
                  aria-label={describe(view, factionName)}
                  tabIndex={
                    selected || (selectedId === null && index === 0) ? 0 : -1
                  }
                  onClick={() => actions.select(run.id)}
                />
                <span className={styles.runId}>
                  #{run.id}
                  {view.matchesSetup && (
                    <span
                      className={styles.matchDot}
                      title="Matches the setup"
                    />
                  )}
                </span>
                <RowLabel view={view} helpers={helpers} />
              </span>
              <span className={styles.odds}>
                <ShareBar result={result} baseline={baseline} size="sm" />
                <span className={styles.triple}>
                  {percent(result.attackerWins)}
                  <i>·</i>
                  {percent(result.draws)}
                  <i>·</i>
                  {percent(result.defenderWins)}
                </span>
              </span>
              <span className={styles.wins}>
                {view.wins === null ? "—" : percent(view.wins)}
              </span>
              <span className={styles.colDelta}>
                {view.isReference ? (
                  <span className={styles.refTag}>ref</span>
                ) : (
                  <Delta
                    value={view.delta}
                    title={`${factionName} against the reference`}
                  />
                )}
              </span>
              <span className={styles.colPlays}>
                <Delta
                  value={view.playsDelta}
                  title={`${factionName} with the plays against every play off`}
                />
              </span>
              <span className={styles.actions}>
                <Tooltip label="Load this setup (L)">
                  <button
                    type="button"
                    tabIndex={-1}
                    className={styles.icon}
                    aria-label={`Load the setup of run ${run.id}`}
                    onClick={() => actions.load(run.id)}
                  >
                    <IconArrowBackUp size={13} />
                  </button>
                </Tooltip>
                <Tooltip label="Compare others with this run (R)">
                  <button
                    type="button"
                    tabIndex={-1}
                    className={styles.icon}
                    data-on={view.isReference || undefined}
                    aria-label={`Make run ${run.id} the reference`}
                    aria-pressed={view.isReference}
                    onClick={() => actions.setReference(run.id)}
                  >
                    <IconAnchor size={13} />
                  </button>
                </Tooltip>
                <Tooltip label="Remove (Delete)">
                  <button
                    type="button"
                    tabIndex={-1}
                    className={styles.icon}
                    aria-label={`Remove run ${run.id}`}
                    onClick={() => actions.remove(run.id)}
                  >
                    <IconX size={13} />
                  </button>
                </Tooltip>
              </span>
            </li>
          );
        })}
      </ol>

      <footer className={styles.footer}>
        <span className={styles.keys}>
          <kbd>↑</kbd>
          <kbd>↓</kbd> walk · <kbd>P</kbd> pin · <kbd>R</kbd> reference ·{" "}
          <kbd>L</kbd> load · <kbd>Del</kbd> remove
        </span>
        {hasHistory && (
          <button type="button" className={styles.clear} onClick={onClear}>
            Clear unpinned
          </button>
        )}
      </footer>
    </section>
  );
}
