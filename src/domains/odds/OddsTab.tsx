import { useEffect, useId, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { IconArrowsExchange, IconRefresh } from "@tabler/icons-react";
import { Alert, Button, SegmentedControl, Select } from "@/ds";
import { getTileById } from "@/entities/lookup/systems";
import { filterPlayersWithAssignedFaction } from "@/entities/game/playerUtils";
import type { Tile } from "@/entities/game/types";
import { useGameData } from "@/state/useGameContext";
import { useFactionHelpers } from "@/domains/map/components/SystemDossier/useFactionHelpers";
import { useCalculateCombatOdds, useCombatOddsOptions } from "./api";
import { latestOf, ledgerOrder, referenceRun, viewRun } from "./bench";
import { Dock, CALCULATE_HINT, type DockStatus } from "./Dock";
import {
  SIDES,
  emptySide,
  toRequest,
  withBoardUnits,
  type OddsDraft,
  type SideKey,
} from "./draft";
import { SCOPE_LABELS, percent, planetName } from "./labels";
import { useOddsStore } from "./oddsStore";
import { defaultCampaignPlanet } from "./prefill";
import { RunDetail } from "./RunDetail";
import { RunLedger, type LedgerActions } from "./RunLedger";
import { useBench, useRunStore, type Run } from "./runStore";
import { compareScenarios, sameBattle, scenarioOf } from "./scenario";
import { SideEditor } from "./SideEditor";
import { SystemPicker } from "./SystemPicker";
import { useViewerFaction } from "./useViewerFaction";
import type {
  CombatOddsRequest,
  CombatOddsScope,
  CombatOddsSideOptions,
} from "./types";
import styles from "./OddsTab.module.css";

const systemName = (tile: Tile | undefined) =>
  tile ? getTileById(tile.systemId)?.name || `System ${tile.systemId}` : "";

function scopesOf(tile: Tile | undefined): CombatOddsScope[] {
  return tile && Object.keys(tile.planets).length > 0
    ? ["SPACE", "GROUND", "CAMPAIGN"]
    : ["SPACE"];
}

/** The request with only the switches the latest options still offer. */
function offeredOnly(
  request: CombatOddsRequest,
  options: CombatOddsSideOptions[] | null,
): CombatOddsRequest {
  if (!options) return request;
  const keep = (side: SideKey, index: number) => {
    const offered = new Set(options[index].switches.map((s) => s.token));
    return request[side].switches.filter((token) => offered.has(token));
  };
  return {
    ...request,
    attacker: { ...request.attacker, switches: keep("attacker", 0) },
    defender: { ...request.defender, switches: keep("defender", 1) },
  };
}

/**
 * Combat odds as a what-if workbench. The setup sits in a sticky sentence
 * with its Calculate button; every calculation lands in a ledger of runs,
 * each labelled by how it differs from a reference run and how far that
 * moved the odds, so a player can try a play, a technology or one more ship
 * and see the difference side by side. Nothing is simulated until Calculate
 * is pressed.
 */
export function OddsTab() {
  const { mapid } = useParams<{ mapid: string }>();
  const gameData = useGameData();
  const gameId = gameData?.gameName ?? mapid ?? "";
  const helpers = useFactionHelpers();
  const viewer = useViewerFaction();
  const storedDraft = useOddsStore((state) => state.drafts[gameId]);
  const setDraft = useOddsStore((state) => state.setDraft);
  const bench = useBench(gameId);
  const store = useRunStore.getState;
  const [viewpoint, setViewpoint] = useState<string | null>(null);
  const formId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const compareRef = useRef<HTMLDivElement>(null);

  const players = filterPlayersWithAssignedFaction(gameData?.playerData ?? []);
  const fallbackAttacker = viewer ?? players[0]?.faction ?? "";
  const fallbackDefender =
    players.find((p) => p.faction !== fallbackAttacker)?.faction ?? "";
  const draft: OddsDraft = storedDraft ?? {
    position: null,
    planet: null,
    scope: "SPACE",
    attacker: emptySide(fallbackAttacker),
    defender: emptySide(fallbackDefender),
  };
  const update = (next: OddsDraft) => setDraft(gameId, next);

  const tiles = gameData?.tiles;
  const tile = draft.position ? tiles?.[draft.position] : undefined;
  const request = toRequest(draft);
  const options = useCombatOddsOptions(gameId, request);
  const sideOptions = options.data
    ? [options.data.sides.attacker, options.data.sides.defender]
    : null;
  const calculate = useCalculateCombatOdds(gameId);
  const sentRequest = request && offeredOnly(request, sideOptions);
  const currentKey = sentRequest ? JSON.stringify(sentRequest) : null;
  const optionsSettling =
    !!request && (options.isLoading || options.isPlaceholderData);

  const scenario = scenarioOf(
    draft,
    sideOptions ?? [null, null],
    tile,
    systemName(tile),
    helpers.playerFor,
  );

  /* ---------- Runs ---------- */

  const { runs } = bench;
  const byId = (id: number | null) =>
    id === null ? null : (runs.find((run) => run.id === id) ?? null);
  const matchRun =
    currentKey !== null
      ? ([...runs].reverse().find((run) => run.key === currentKey) ?? null)
      : null;
  const basisRun =
    matchRun ??
    (() => {
      const chosen = byId(bench.basisId);
      return chosen && sameBattle(chosen.scenario, scenario)
        ? chosen
        : latestOf(runs, scenario);
    })();
  const basisSameBattle = !!basisRun && sameBattle(basisRun.scenario, scenario);
  const changes =
    basisRun && basisSameBattle && !matchRun
      ? compareScenarios(basisRun.scenario, scenario, helpers.displayName)
          .changes
      : [];
  const selectedRun = byId(bench.selectedId) ?? runs.at(-1) ?? null;
  const reference = referenceRun(runs, bench.referenceId, selectedRun);

  const factionsNow = [draft.attacker.faction, draft.defender.faction];
  const perspective =
    viewpoint && factionsNow.includes(viewpoint)
      ? viewpoint
      : viewer && factionsNow.includes(viewer)
        ? viewer
        : draft.attacker.faction;
  const view = (run: Run, faction = perspective) =>
    viewRun(run, reference, currentKey, faction, helpers.displayName);
  const views = ledgerOrder(runs).map((run) => view(run));
  const fought = (run: Run, faction: string | null) =>
    !!faction &&
    (run.scenario.attacker.faction === faction ||
      run.scenario.defender.faction === faction);
  const detailFaction =
    !selectedRun || fought(selectedRun, perspective)
      ? perspective
      : viewer && fought(selectedRun, viewer)
        ? viewer
        : selectedRun.scenario.attacker.faction;
  const selectedView = selectedRun ? view(selectedRun, detailFaction) : null;
  const referenceView = reference ? view(reference, detailFaction) : null;

  const actions: LedgerActions = {
    select: (id) => store().select(gameId, id),
    togglePin: (id) => store().togglePin(gameId, id),
    setReference: (id) =>
      store().setReference(gameId, bench.referenceId === id ? null : id),
    load: (id) => {
      const run = byId(id);
      if (!run) return;
      update(run.draft);
      store().setBasis(gameId, id);
    },
    remove: (id) => store().remove(gameId, id),
  };

  const canCalculate =
    !!sentRequest && !optionsSettling && !calculate.isPending;
  const runCalculation = () => {
    if (!sentRequest || !currentKey || !canCalculate) return;
    const key = currentKey;
    const sent = { draft, scenario };
    calculate.mutate(sentRequest, {
      onSuccess: (response) =>
        store().record(gameId, { key, ...sent, response }),
    });
  };

  const calculateRef = useRef(runCalculation);
  useEffect(() => {
    calculateRef.current = runCalculation;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
      if (!rootRef.current?.offsetParent) return;
      event.preventDefault();
      calculateRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Scrolls the tab's own scroll area, never the page, so the dock stays put. */
  const jumpToRuns = () => {
    const target = compareRef.current;
    const dock = rootRef.current?.querySelector("[data-dock]");
    let scroller = target?.parentElement ?? null;
    while (scroller && scroller.scrollHeight <= scroller.clientHeight)
      scroller = scroller.parentElement;
    if (!target || !scroller) return;
    const below = dock?.getBoundingClientRect().bottom ?? 0;
    scroller.scrollBy({
      top: target.getBoundingClientRect().top - below - 8,
      behavior: "smooth",
    });
  };

  /* ---------- Setup edits ---------- */

  const systems = Object.values(tiles ?? {})
    .map((t) => ({ position: t.position, name: systemName(t) }))
    .sort((a, b) =>
      a.position.localeCompare(b.position, undefined, { numeric: true }),
    );
  const scopes = scopesOf(tile);
  const planets = tile
    ? Object.keys(tile.planets).map((id) => ({
        value: id,
        label: planetName(id),
      }))
    : [];

  const chooseSystem = (position: string) => {
    const next = tiles?.[position];
    const scope = scopesOf(next).includes(draft.scope) ? draft.scope : "SPACE";
    update(
      withBoardUnits(
        {
          ...draft,
          position,
          scope,
          planet: next
            ? defaultCampaignPlanet(
                next,
                draft.defender.faction,
                helpers.playerFor,
              )
            : null,
        },
        tiles,
        helpers.playerFor,
      ),
    );
  };

  const chooseFaction = (sideKey: SideKey, faction: string) => {
    const other: SideKey = sideKey === "attacker" ? "defender" : "attacker";
    const swapped = draft[other].faction === faction;
    const next: OddsDraft = {
      ...draft,
      [sideKey]: emptySide(faction),
      [other]: swapped ? emptySide(draft[sideKey].faction) : draft[other],
    };
    const fromBoard = withBoardUnits(next, tiles, helpers.playerFor);
    update({
      ...next,
      [sideKey]: fromBoard[sideKey],
      [other]: swapped ? fromBoard[other] : next[other],
    });
  };

  const factionChoices = players.map((p) => ({
    value: p.faction,
    label: helpers.displayName(p.faction),
  }));

  /* ---------- Status ---------- */

  const status: DockStatus = (() => {
    if (!draft.position)
      return { kind: "note", text: "Choose a system to fight in." };
    if (!request) return { kind: "note", text: "Choose a planet to invade." };
    if (calculate.isPending)
      return { kind: "busy", text: "Simulating thousands of battles…" };
    if (optionsSettling)
      return { kind: "busy", text: "Loading what each side can bring…" };
    if (matchRun) return { kind: "fresh", run: matchRun };
    if (basisRun && basisSameBattle && changes.length > 0)
      return { kind: "changed", run: basisRun, changes };
    if (runs.length > 0 && !basisSameBattle)
      return {
        kind: "note",
        text: "A new battle. Calculate to add it to the ledger.",
      };
    return {
      kind: "note",
      text: `Set up both sides, then calculate${CALCULATE_HINT}.`,
    };
  })();

  const headline = matchRun ?? (basisSameBattle ? basisRun : null);
  const headlineStale = !!headline && headline !== matchRun;
  const announce =
    matchRun && !calculate.isPending
      ? `Run ${matchRun.id}: ${helpers.displayName(matchRun.scenario.attacker.faction)} wins ${percent(matchRun.response.result.attackerWins)}, draw ${percent(matchRun.response.result.draws)}, ${helpers.displayName(matchRun.scenario.defender.faction)} wins ${percent(matchRun.response.result.defenderWins)}.`
      : null;

  return (
    <div className={styles.bench} ref={rootRef}>
      <section className={styles.setup} aria-label="Battle">
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor={`${formId}-system`}>
            System
          </label>
          <SystemPicker
            inputId={`${formId}-system`}
            systems={systems}
            value={draft.position}
            onChange={chooseSystem}
          />
        </div>
        {scopes.length > 1 && (
          <div className={styles.field}>
            <span className={styles.fieldLabel} id={`${formId}-scope`}>
              Combat
            </span>
            <SegmentedControl
              aria-label="Combat to simulate"
              size="sm"
              value={draft.scope}
              onChange={(value) =>
                update({ ...draft, scope: value as CombatOddsScope })
              }
              data={scopes.map((value) => ({
                value,
                label: SCOPE_LABELS[value],
              }))}
            />
          </div>
        )}
        {draft.scope !== "SPACE" && planets.length > 0 && (
          <Select
            className={styles.planet}
            label="Planet"
            data={planets}
            value={draft.planet}
            placeholder="Choose a planet"
            allowDeselect={false}
            onChange={(planet) =>
              planet &&
              update(
                withBoardUnits({ ...draft, planet }, tiles, helpers.playerFor),
              )
            }
          />
        )}
        <div className={styles.setupActions}>
          <Button
            size="xs"
            variant="default"
            leftSection={<IconArrowsExchange size={13} />}
            onClick={() =>
              update({
                ...draft,
                attacker: draft.defender,
                defender: draft.attacker,
              })
            }
          >
            Swap sides
          </Button>
          {draft.position && (
            <Button
              size="xs"
              variant="subtle"
              leftSection={<IconRefresh size={13} />}
              onClick={() =>
                update(withBoardUnits(draft, tiles, helpers.playerFor))
              }
            >
              Units from board
            </Button>
          )}
        </div>
      </section>

      <Dock
        scenario={draft.position ? scenario : null}
        ready={!!request}
        status={status}
        headline={headline}
        headlineStale={headlineStale}
        calculating={calculate.isPending}
        canCalculate={canCalculate}
        runCount={runs.length}
        helpers={helpers}
        announce={announce}
        onCalculate={runCalculation}
        onJump={jumpToRuns}
      />

      <div className={styles.body}>
        <div className={styles.editor}>
          {options.error && (
            <Alert color="red" title="Combat options unavailable">
              {options.error.message}
            </Alert>
          )}
          <div className={styles.sides}>
            {SIDES.map((sideKey, index) => (
              <SideEditor
                key={sideKey}
                sideKey={sideKey}
                side={draft[sideKey]}
                draft={draft}
                tile={tile}
                options={sideOptions?.[index] ?? null}
                resolved={scenario[sideKey]}
                basis={
                  basisRun && basisSameBattle && !matchRun
                    ? basisRun.scenario[sideKey]
                    : null
                }
                isViewer={viewer === draft[sideKey].faction}
                factions={factionChoices}
                helpers={helpers}
                onChange={(side) => update({ ...draft, [sideKey]: side })}
                onFaction={(faction) => chooseFaction(sideKey, faction)}
              />
            ))}
          </div>
        </div>

        <div
          className={styles.compare}
          ref={compareRef}
          aria-busy={calculate.isPending}
        >
          {calculate.error && (
            <Alert color="red" title="Combat odds unavailable">
              {calculate.error.message}
            </Alert>
          )}
          {selectedView ? (
            <div className={styles.plate}>
              <RunDetail
                view={selectedView}
                reference={referenceView}
                faction={detailFaction}
                otherBattle={
                  !!selectedRun && !sameBattle(selectedRun.scenario, scenario)
                }
                stale={selectedRun === basisRun && basisSameBattle && !matchRun}
                helpers={helpers}
                actions={actions}
              />
            </div>
          ) : (
            <div className={styles.plate}>
              <EmptyBench />
            </div>
          )}
          {(runs.length > 0 || calculate.isPending) && (
            <div className={styles.plate}>
              <RunLedger
                views={views}
                selectedId={selectedRun?.id ?? null}
                pending={calculate.isPending}
                pendingChanges={changes}
                faction={perspective}
                factions={factionsNow}
                helpers={helpers}
                actions={actions}
                onFaction={setViewpoint}
                onClear={() => store().clearHistory(gameId)}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyBench() {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyTitle}>No runs yet</span>
      <ol className={styles.steps}>
        <li>
          Set up the battle and press <b>Calculate</b>
          {CALCULATE_HINT}. The bot simulates it thousands of times.
        </li>
        <li>
          Change one thing: a play, a technology, one more ship. The dock lists
          what changed; calculate again.
        </li>
        <li>
          Every run lands in a ledger labelled by what it changed and how far
          that moved the odds. Pin the ones worth keeping; make one the
          reference to measure the rest against.
        </li>
      </ol>
    </div>
  );
}
