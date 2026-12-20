import { useId, useState } from "react";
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
import { useGameData } from "@/state/useGameContext";
import { RailLabel } from "@/domains/objectives/components/RailLabel";
import { useFactionHelpers } from "@/domains/map/components/SystemDossier/useFactionHelpers";
import { useCalculateCombatOdds, useCombatOddsOptions } from "./api";
import {
  SIDES,
  emptySide,
  toRequest,
  withBoardUnits,
  type OddsDraft,
  type SideKey,
} from "./draft";
import { SCOPE_LABELS, percent, planetName } from "./labels";
import { defaultCampaignPlanet } from "./prefill";
import { useOddsStore } from "./oddsStore";
import { useViewerFaction } from "./useViewerFaction";
import type {
  CombatOddsRequest,
  CombatOddsResponse,
  CombatOddsScope,
  CombatOddsSideOptions,
} from "./types";
import { OddsResult } from "./OddsResult";
import { SidePanel } from "./SidePanel";
import { SystemPicker } from "./SystemPicker";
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

/**
 * Combat odds for any combat the game allows, simulated by the bot. The
 * system dossier opens it on the board's forces; every side's faction,
 * units, technologies, PDS and played cards can then be changed, and the
 * odds are asked for only when Calculate is pressed.
 */
export function OddsTab() {
  const { mapid } = useParams<{ mapid: string }>();
  const gameData = useGameData();
  const gameId = gameData?.gameName ?? mapid ?? "";
  const helpers = useFactionHelpers();
  const viewer = useViewerFaction();
  const storedDraft = useOddsStore((state) => state.drafts[gameId]);
  const setDraft = useOddsStore((state) => state.setDraft);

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
  const formId = useId();

  const tiles = gameData?.tiles;
  const tile = draft.position ? tiles?.[draft.position] : undefined;
  const request = toRequest(draft);
  const options = useCombatOddsOptions(gameId, request);
  const sideOptions = options.data
    ? [options.data.sides.attacker, options.data.sides.defender]
    : null;
  const calculate = useCalculateCombatOdds(gameId);
  const [calculated, setCalculated] = useState<{
    key: string;
    draft: OddsDraft;
    response: CombatOddsResponse;
  } | null>(null);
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

  const runCalculation = () => {
    if (!sentRequest || !currentKey) return;
    const key = currentKey;
    const sentDraft = draft;
    calculate.mutate(sentRequest, {
      onSuccess: (response) =>
        setCalculated({ key, draft: sentDraft, response }),
    });
  };

  const response = calculated?.response ?? null;
  const stale = !!response && calculated?.key !== currentKey;

  const switchLabel = (side: SideKey, token: string) =>
    sideOptions?.[SIDES.indexOf(side)].switches.find((s) => s.token === token)
      ?.label ?? token;

  const battleName = (battle: OddsDraft) => {
    const battleTile = battle.position ? tiles?.[battle.position] : undefined;
    const system = battleTile ? systemName(battleTile) : battle.position;
    const planet = battle.planet ? planetName(battle.planet) : system;
    if (battle.scope === "GROUND") return `Ground combat on ${planet}`;
    if (battle.scope === "CAMPAIGN")
      return `Space combat and invasion of ${planet}`;
    return `Space combat in ${system}`;
  };

  const loadingOptions =
    !!request && (options.isLoading || options.isPlaceholderData);
  const statusNote = () => {
    if (!draft.position) return "Choose a system to fight in.";
    if (!request) return "Choose a planet to invade.";
    if (calculate.isPending) return null;
    if (stale) return "The setup changed. Calculate again to update the odds.";
    if (!response && !calculate.error)
      return "Set up both sides, then calculate. The bot simulates the battle thousands of times.";
    return null;
  };
  const status = statusNote();
  const announce =
    response && calculated && !stale && !calculate.isPending
      ? `${helpers.displayName(calculated.draft.attacker.faction)} wins ${percent(response.result.attackerWins)}, draw ${percent(response.result.draws)}, ${helpers.displayName(calculated.draft.defender.faction)} wins ${percent(response.result.defenderWins)}.`
      : null;

  return (
    <div className={styles.layout}>
      <div className={styles.rail}>
        <section className={styles.box} aria-labelledby={`${formId}-combat`}>
          <RailLabel>
            <span id={`${formId}-combat`}>Battle</span>
          </RailLabel>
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
            </div>
          )}
          {draft.scope !== "SPACE" && planets.length > 0 && (
            <Select
              label="Planet"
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
          <div className={styles.actions}>
            <Button
              size="xs"
              variant="default"
              leftSection={<IconArrowsExchange size={14} />}
              onClick={swapSides}
            >
              Swap sides
            </Button>
            {draft.position && (
              <Button
                size="xs"
                variant="subtle"
                leftSection={<IconRefresh size={14} />}
                onClick={() =>
                  update(withBoardUnits(draft, tiles, helpers.playerFor))
                }
              >
                Reset units to board
              </Button>
            )}
          </div>
        </section>

        <section
          className={`${styles.box} ${styles.odds}`}
          aria-labelledby={`${formId}-odds`}
          aria-busy={calculate.isPending}
        >
          <RailLabel
            meta={
              stale ? (
                <span className={styles.outdated}>Out of date</span>
              ) : response && calculated ? (
                `${response.result.iterations.toLocaleString()} battles`
              ) : undefined
            }
          >
            <span id={`${formId}-odds`}>Odds</span>
          </RailLabel>
          <Button
            fullWidth
            leftSection={<IconPercentage size={16} />}
            onClick={runCalculation}
            loading={calculate.isPending}
            disabled={
              !sentRequest || options.isPlaceholderData || options.isLoading
            }
          >
            {calculated ? "Calculate again" : "Calculate"}
          </Button>
          <div aria-live="polite" className={styles.status}>
            {calculate.isPending && !response ? (
              <span className={styles.loading}>
                <Loader size="xs" /> Simulating battles…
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
          {calculate.error && (
            <Alert color="red" title="Combat odds unavailable">
              {calculate.error.message}
            </Alert>
          )}
          {response && calculated && (
            <OddsResult
              response={response}
              draft={calculated.draft}
              helpers={helpers}
              switchLabel={switchLabel}
              caption={battleName(calculated.draft)}
              stale={stale || calculate.isPending}
            />
          )}
        </section>
      </div>

      <div className={styles.main}>
        {options.error && (
          <Alert color="red" title="Combat options unavailable">
            {options.error.message}
          </Alert>
        )}
        <div className={styles.sides}>
          {SIDES.map((sideKey, index) => (
            <SidePanel
              key={sideKey}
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
          ))}
        </div>
      </div>
    </div>
  );
}
