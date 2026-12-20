import {
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { useParams } from "react-router-dom";
import {
  IconArrowsExchange,
  IconPercentage,
  IconRefresh,
} from "@tabler/icons-react";
import { Alert, Button, Loader, SegmentedControl, Select } from "@/ds";
import { getTileById } from "@/entities/lookup/systems";
import { filterPlayersWithAssignedFaction } from "@/entities/game/playerUtils";
import type { Tile } from "@/entities/game/types";
import type { Tiles } from "@/entities/game/anomalies";
import { useGameData } from "@/state/useGameContext";
import { RailLabel } from "@/domains/objectives/components/RailLabel";
import { useFactionHelpers } from "@/domains/map/components/SystemDossier/useFactionHelpers";
import { useCalculateCombatOdds, useCombatOddsOptions } from "./api";
import {
  emptySide,
  toRequest,
  withBoardUnits,
  type OddsDraft,
  type SideKey,
} from "./draft";
import { visibleTriplet } from "./fleet";
import { SCOPE_LABELS, percent, planetName } from "./labels";
import { defaultCampaignPlanet } from "./prefill";
import { useOddsStore } from "./oddsStore";
import { useDockLift } from "./useDockLift";
import { useViewerFaction } from "./useViewerFaction";
import type {
  CombatOddsRequest,
  CombatOddsResponse,
  CombatOddsScope,
  CombatOddsSideOptions,
} from "./types";
import { FleetMat } from "./FleetMat";
import { Readout } from "./Readout";
import { SystemPicker } from "./SystemPicker";
import { TugOfWar, type MeterState } from "./TugOfWar";
import styles from "./OddsTab.module.css";

const systemName = (tile: Tile) =>
  getTileById(tile.systemId)?.name || `System ${tile.systemId}`;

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

type Calculated = {
  key: string;
  draft: OddsDraft;
  response: CombatOddsResponse;
};

/**
 * Combat odds laid out like the table: the attacker's mat and the
 * defender's face each other across a battle line, and the odds sit on the
 * line between them as a tug of war. Units are plastic tapped into the
 * fight, plays are cards flipped into play, and the bot simulates the battle
 * only when Calculate is pressed. The system dossier opens the tab on the
 * board's forces.
 */
export function OddsTab() {
  const { mapid } = useParams<{ mapid: string }>();
  const gameData = useGameData();
  const gameId = gameData?.gameName ?? mapid ?? "";
  const helpers = useFactionHelpers();
  const viewer = useViewerFaction();
  const storedDraft = useOddsStore((state) => state.drafts[gameId]);
  const setDraft = useOddsStore((state) => state.setDraft);
  const formId = useId();
  const scoreRef = useRef<HTMLElement>(null);
  useDockLift(scoreRef);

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
  const [calculated, setCalculated] = useState<Calculated | null>(null);
  const sentRequest = request && offeredOnly(request, sideOptions);
  const currentKey = sentRequest ? JSON.stringify(sentRequest) : null;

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

  const swapSides = () =>
    update({ ...draft, attacker: draft.defender, defender: draft.attacker });

  const factionChoices = players.map((p) => ({
    value: p.faction,
    label: helpers.displayName(p.faction),
  }));

  const optionsSettling = options.isPlaceholderData || options.isLoading;
  const canCalculate =
    !!sentRequest && !optionsSettling && !calculate.isPending;
  const runCalculation = () => {
    if (!canCalculate || !sentRequest || !currentKey) return;
    const key = currentKey;
    const sentDraft = draft;
    calculate.mutate(sentRequest, {
      onSuccess: (response) =>
        setCalculated({ key, draft: sentDraft, response }),
    });
  };
  const calculateOnShortcut = (event: KeyboardEvent) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      runCalculation();
    }
  };

  const response = calculated?.response ?? null;
  const stale = !!response && calculated?.key !== currentKey;
  const meterState: MeterState = calculate.isPending
    ? "pending"
    : !response
      ? "empty"
      : stale
        ? "stale"
        : "fresh";
  const shown = calculated?.draft ?? draft;

  const loadingOptions = !!request && optionsSettling;
  const statusNote = () => {
    if (!draft.position) return "Choose a system to fight over.";
    if (!request) return "Choose a planet to invade.";
    if (calculate.isPending) return null;
    if (stale)
      return "The table has changed since these odds. Calculate to update them.";
    if (!response && !calculate.error)
      return "Set out both sides, then calculate. The bot fights the battle thousands of times.";
    return null;
  };
  const status = statusNote();
  const announce =
    response && calculated && meterState === "fresh"
      ? `${helpers.displayName(calculated.draft.attacker.faction)} wins ${percent(response.result.attackerWins)}, draw ${percent(response.result.draws)}, ${helpers.displayName(calculated.draft.defender.faction)} wins ${percent(response.result.defenderWins)}.`
      : null;

  return (
    <div
      className={styles.table}
      onKeyDown={calculateOnShortcut}
      style={
        {
          "--a": visibleTriplet(helpers.rgb(draft.attacker.faction)),
          "--d": visibleTriplet(helpers.rgb(draft.defender.faction)),
        } as CSSProperties
      }
    >
      <div className={styles.attacker}>{mat("attacker", 0)}</div>

      <div className={styles.centre}>
        <section className={styles.field} aria-labelledby={`${formId}-field`}>
          <RailLabel
            rule
            meta={
              draft.position && (
                <button
                  type="button"
                  className={styles.link}
                  onClick={() =>
                    update(withBoardUnits(draft, tiles, helpers.playerFor))
                  }
                >
                  <IconRefresh size={11} aria-hidden /> Board forces
                </button>
              )
            }
          >
            <span id={`${formId}-field`}>Battlefield</span>
          </RailLabel>
          <SystemPicker
            inputId={`${formId}-system`}
            systems={systems}
            value={draft.position}
            onChange={chooseSystem}
          />
          {scopes.length > 1 && (
            <SegmentedControl
              aria-label="Combat to simulate"
              size="xs"
              fullWidth
              value={draft.scope}
              onChange={(value) =>
                update({ ...draft, scope: value as CombatOddsScope })
              }
              data={scopes.map((value) => ({
                value,
                label: SCOPE_LABELS[value],
              }))}
            />
          )}
          {draft.scope !== "SPACE" && planets.length > 0 && (
            <Select
              aria-label="Planet"
              size="xs"
              data={planets}
              value={draft.planet}
              placeholder="Choose a planet"
              allowDeselect={false}
              onChange={(planet) =>
                planet &&
                update(
                  withBoardUnits(
                    { ...draft, planet },
                    tiles,
                    helpers.playerFor,
                  ),
                )
              }
            />
          )}
        </section>

        <section
          ref={scoreRef}
          className={styles.score}
          data-state={meterState}
          aria-labelledby={`${formId}-odds`}
          aria-busy={calculate.isPending}
        >
          <h2 id={`${formId}-odds`} className={styles.srOnly}>
            Odds
          </h2>
          {stale && (
            <span className={styles.outdated} aria-hidden>
              Out of date
            </span>
          )}
          <TugOfWar
            attacker={shown.attacker.faction}
            defender={shown.defender.faction}
            result={response?.result ?? null}
            baseline={response?.baseline ?? null}
            state={meterState}
            helpers={helpers}
          />
          <div className={styles.actions}>
            <Button
              variant="default"
              size="sm"
              className={styles.swap}
              aria-label="Swap attacker and defender"
              title="Swap attacker and defender"
              onClick={swapSides}
            >
              <IconArrowsExchange size={15} />
            </Button>
            <Button
              fullWidth
              size="sm"
              className={styles.calculate}
              data-attention={stale || undefined}
              title="Calculate (Ctrl or ⌘ + Enter)"
              leftSection={
                stale ? <IconRefresh size={16} /> : <IconPercentage size={16} />
              }
              onClick={runCalculation}
              loading={calculate.isPending}
              disabled={!canCalculate}
            >
              {stale
                ? "Recalculate"
                : response
                  ? "Calculate again"
                  : "Calculate odds"}
            </Button>
          </div>
          <div aria-live="polite" className={styles.status}>
            {calculate.isPending ? (
              <span className={styles.loading}>
                <Loader size="xs" /> Fighting it out…
              </span>
            ) : loadingOptions ? (
              <span className={styles.loading}>
                <Loader size="xs" /> Loading what each side can bring…
              </span>
            ) : (
              status && <span className={styles.note}>{status}</span>
            )}
            {announce && <span className={styles.srOnly}>{announce}</span>}
          </div>
        </section>

        <div className={styles.readout}>
          {calculate.error && (
            <Alert color="red" title="Combat odds unavailable">
              {calculate.error.message}
            </Alert>
          )}
          {options.error && (
            <Alert color="red" title="Combat options unavailable">
              {options.error.message}
            </Alert>
          )}
          {response && calculated && (
            <Readout
              response={response}
              draft={calculated.draft}
              sideOptions={sideOptions}
              helpers={helpers}
              stale={stale || calculate.isPending}
              caption={battleName(calculated.draft, tiles)}
            />
          )}
        </div>
      </div>

      <div className={styles.defender}>{mat("defender", 1)}</div>
    </div>
  );

  function mat(sideKey: SideKey, index: number) {
    return (
      <FleetMat
        sideKey={sideKey}
        side={draft[sideKey]}
        draft={draft}
        tile={tile}
        options={sideOptions?.[index] ?? null}
        isViewer={viewer === draft[sideKey].faction}
        factions={factionChoices}
        helpers={helpers}
        onChange={(side) => update({ ...draft, [sideKey]: side })}
        onFaction={(faction) => chooseFaction(sideKey, faction)}
      />
    );
  }
}

function battleName(battle: OddsDraft, tiles: Tiles | undefined): string {
  const battleTile = battle.position ? tiles?.[battle.position] : undefined;
  const system = battleTile ? systemName(battleTile) : (battle.position ?? "");
  const planet = battle.planet ? planetName(battle.planet) : system;
  if (battle.scope === "GROUND") return `Ground combat on ${planet}`;
  if (battle.scope === "CAMPAIGN")
    return `Space combat and invasion of ${planet}`;
  return `Space combat in ${system}`;
}
