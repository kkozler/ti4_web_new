import { useState, type CSSProperties } from "react";
import { useParams } from "react-router-dom";
import cx from "clsx";
import { IconArrowsExchange, IconPercentage } from "@tabler/icons-react";
import {
  Alert,
  Button,
  Loader,
  NumberInput,
  SegmentedControl,
  Select,
  Switch,
  Tooltip,
} from "@/ds";
import { FactionIcon } from "@/shared/ui/FactionIcon";
import { getPlanetData } from "@/entities/lookup/planets";
import { getTileById } from "@/entities/lookup/systems";
import { filterPlayersWithAssignedFaction } from "@/entities/game/playerUtils";
import type { Tile } from "@/entities/game/types";
import { useGameData } from "@/state/useGameContext";
import { formatStat } from "@/domains/map/components/SystemDossier/fleetMath";
import {
  useFactionHelpers,
  type FactionHelpers,
} from "@/domains/map/components/SystemDossier/useFactionHelpers";
import { useCalculateCombatOdds, useCombatOddsOptions } from "./api";
import {
  SIDES,
  emptySide,
  inScope,
  toRequest,
  withBoardUnits,
  type OddsDraft,
  type OddsSideDraft,
  type SideKey,
} from "./draft";
import {
  addableUnits,
  boardPds,
  defaultCampaignPlanet,
  type OddsUnit,
} from "./prefill";
import { useOddsStore } from "./oddsStore";
import { useViewerFaction } from "./useViewerFaction";
import type {
  CombatOddsRequest,
  CombatOddsResponse,
  CombatOddsResult,
  CombatOddsScope,
  CombatOddsSideOptions,
} from "./types";
import { TechPicker } from "./TechPicker";
import styles from "./OddsTab.module.css";

const SCOPE_LABELS: Record<CombatOddsScope, string> = {
  SPACE: "Space combat",
  GROUND: "Ground combat",
  CAMPAIGN: "Space + invasion",
};

const SIDE_LABELS: Record<SideKey, string> = {
  attacker: "Attacker",
  defender: "Defender",
};

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

const planetName = (planetId: string) =>
  getPlanetData(planetId)?.name ?? planetId;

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

function OddsBar({
  result,
  draft,
  helpers,
}: {
  result: CombatOddsResult;
  draft: OddsDraft;
  helpers: FactionHelpers;
}) {
  const attackerName = helpers.displayName(draft.attacker.faction);
  const defenderName = helpers.displayName(draft.defender.faction);
  const segments = [
    { key: "a", className: styles.barAttacker, value: result.attackerWins },
    { key: "x", className: styles.barDraw, value: result.draws },
    { key: "d", className: styles.barDefender, value: result.defenderWins },
  ];
  return (
    <>
      <div
        className={styles.bar}
        style={
          {
            "--a": helpers.rgb(draft.attacker.faction),
            "--d": helpers.rgb(draft.defender.faction),
          } as CSSProperties
        }
        role="img"
        aria-label={`${attackerName} wins ${percent(result.attackerWins)}, draw ${percent(result.draws)}, ${defenderName} wins ${percent(result.defenderWins)}`}
      >
        {segments.map((segment) => (
          <span
            key={segment.key}
            className={segment.className}
            style={{ width: `${segment.value * 100}%` }}
            aria-hidden
          >
            {segment.value >= 0.08 ? percent(segment.value) : ""}
          </span>
        ))}
      </div>
      <dl className={styles.legend}>
        <div>
          <dt>{attackerName} wins</dt>
          <dd>{percent(result.attackerWins)}</dd>
        </div>
        <div>
          <dt>Draw</dt>
          <dd>{percent(result.draws)}</dd>
        </div>
        <div>
          <dt>{defenderName} wins</dt>
          <dd>{percent(result.defenderWins)}</dd>
        </div>
      </dl>
    </>
  );
}

function ResultBlock({
  response,
  draft,
  stale,
  helpers,
}: {
  response: CombatOddsResponse;
  draft: OddsDraft;
  stale: boolean;
  helpers: FactionHelpers;
}) {
  const { result, baseline } = response;
  const attackerName = helpers.displayName(draft.attacker.faction);
  const defenderName = helpers.displayName(draft.defender.faction);
  return (
    <section
      className={cx(styles.result, stale && styles.stale)}
      aria-live="polite"
    >
      <OddsBar result={result} draft={draft} helpers={helpers} />
      {baseline && (
        <div className={styles.delta}>
          With every switch off: {attackerName} {percent(baseline.attackerWins)}{" "}
          · {defenderName} {percent(baseline.defenderWins)}
        </div>
      )}
      <dl className={styles.legend}>
        <div>
          <dt>Expected survivors</dt>
          <dd>
            {attackerName} {formatStat(result.expectedAttackerSurvivors)} ·{" "}
            {defenderName} {formatStat(result.expectedDefenderSurvivors)}
          </dd>
        </div>
        {draft.scope !== "SPACE" && result.planetTaken !== null && (
          <div>
            <dt>Planet taken</dt>
            <dd>{percent(result.planetTaken)}</dd>
          </div>
        )}
        <div>
          <dt>Battles simulated</dt>
          <dd>{result.iterations.toLocaleString()}</dd>
        </div>
      </dl>
      <Modelled response={response} draft={draft} helpers={helpers} />
    </section>
  );
}

function Modelled({
  response,
  draft,
  helpers,
}: {
  response: CombatOddsResponse;
  draft: OddsDraft;
  helpers: FactionHelpers;
}) {
  const dropped = SIDES.flatMap((side) =>
    response.dropped[side].map((token) => `${token} (${SIDE_LABELS[side]})`),
  );
  return (
    <details className={styles.unmodeled}>
      <summary>What the simulation includes</summary>
      {SIDES.filter((side) => response.modelled[side].length > 0).map(
        (side) => (
          <p key={side}>
            {helpers.displayName(draft[side].faction)}:{" "}
            {response.modelled[side].join(", ")}
          </p>
        ),
      )}
      {dropped.length > 0 && <p>Not applied: {dropped.join(", ")}</p>}
      <p>
        Unit stats, the technologies chosen here, unlocked leaders, relics and
        declared modifiers are included. Some abilities the bot resolves through
        its own buttons are left out, and nobody retreats.
      </p>
    </details>
  );
}

function UnitInputs({
  unit,
  onChange,
}: {
  unit: OddsUnit;
  onChange: (unit: OddsUnit) => void;
}) {
  const toCount = (value: number | string) =>
    Math.max(0, Math.floor(Number(value) || 0));
  return (
    <div className={styles.unit}>
      <NumberInput
        label={unit.name}
        value={unit.count}
        min={0}
        max={99}
        size="xs"
        onChange={(value) => {
          const count = toCount(value);
          onChange({ ...unit, count, damaged: Math.min(unit.damaged, count) });
        }}
      />
      {unit.sustains && (
        <NumberInput
          label={
            <>
              Damaged<span className={styles.srOnly}> {unit.name}</span>
            </>
          }
          value={unit.damaged}
          min={0}
          max={unit.count}
          size="xs"
          onChange={(value) =>
            onChange({ ...unit, damaged: Math.min(toCount(value), unit.count) })
          }
        />
      )}
    </div>
  );
}

function SideColumn({
  sideKey,
  side,
  draft,
  tile,
  options,
  isViewer,
  factions,
  helpers,
  onChange,
  onFaction,
}: {
  sideKey: SideKey;
  side: OddsSideDraft;
  draft: OddsDraft;
  tile: Tile | undefined;
  options: CombatOddsSideOptions | null;
  isViewer: boolean;
  factions: { value: string; label: string; disabled?: boolean }[];
  helpers: FactionHelpers;
  onChange: (side: OddsSideDraft) => void;
  onFaction: (faction: string) => void;
}) {
  const name = helpers.displayName(side.faction);
  const offered = new Map(
    (options?.units ?? []).map((unit) => [unit.asyncId, unit]),
  );
  const asOffered = (unit: OddsUnit): OddsUnit => {
    const match = offered.get(unit.asyncId);
    return match
      ? { ...unit, name: match.name, sustains: match.sustains }
      : unit;
  };
  const shown = side.units
    .filter((unit) => inScope(unit, draft.scope))
    .map(asOffered);
  const addable = addableUnits(helpers.playerFor(side.faction), side.units)
    .filter((unit) => inScope(unit, draft.scope))
    .map(asOffered);
  const hasPlanets = !!tile && Object.keys(tile.planets).length > 0;
  const pdsPlanet = draft.scope === "SPACE" ? null : draft.planet;
  const pds =
    side.pds ?? boardPds(tile, pdsPlanet, side.faction, helpers.playerFor);
  const researched =
    options?.techs.filter((tech) => tech.researched).map((tech) => tech.id) ??
    [];
  const techs = side.techs ?? researched;

  return (
    <section
      className={styles.side}
      aria-label={`${SIDE_LABELS[sideKey]}: ${name}`}
    >
      <header className={styles.sideHead}>
        <FactionIcon faction={side.faction} w={18} h={18} />
        <Select
          aria-label={`${SIDE_LABELS[sideKey]} faction`}
          size="xs"
          data={factions}
          value={side.faction}
          allowDeselect={false}
          onChange={(value) => value && onFaction(value)}
        />
        <span className={styles.label}>
          {SIDE_LABELS[sideKey]}
          {isViewer ? " · you" : ""}
        </span>
      </header>

      {shown.length === 0 && (
        <span className={styles.none}>No units for this combat</span>
      )}
      {shown.map((unit) => (
        <UnitInputs
          key={unit.asyncId}
          unit={unit}
          onChange={(next) =>
            onChange({
              ...side,
              units: side.units.map((u) =>
                u.asyncId === next.asyncId ? next : u,
              ),
            })
          }
        />
      ))}
      {addable.length > 0 && (
        <Select
          aria-label={`Add a unit to ${name}`}
          size="xs"
          placeholder="Add unit"
          value={null}
          data={addable.map((unit) => ({
            value: unit.asyncId,
            label: unit.name,
          }))}
          onChange={(asyncId) => {
            const unit = addable.find((u) => u.asyncId === asyncId);
            if (unit) {
              onChange({
                ...side,
                units: [...side.units, { ...unit, count: 1 }],
              });
            }
          }}
        />
      )}

      {hasPlanets && (
        <NumberInput
          label={
            pdsPlanet ? `PDS on ${planetName(pdsPlanet)}` : "PDS in the system"
          }
          size="xs"
          min={0}
          max={99}
          value={pds}
          onChange={(value) =>
            onChange({
              ...side,
              pds: Math.max(0, Math.floor(Number(value) || 0)),
            })
          }
        />
      )}

      {options && (
        <TechPicker
          techs={options.techs}
          value={techs}
          onChange={(value) => onChange({ ...side, techs: value })}
        />
      )}
      {side.techs !== null && (
        <button
          type="button"
          className={styles.reset}
          onClick={() => onChange({ ...side, techs: null })}
        >
          Use researched technologies
        </button>
      )}

      {options && options.switches.length > 0 && (
        <fieldset className={styles.switchGroup}>
          <legend className={styles.label}>Plays</legend>
          {options.switches.map((option) => (
            <Switch
              key={option.token}
              size="xs"
              checked={side.switches.includes(option.token)}
              onChange={(event) => {
                const on = event.currentTarget.checked;
                onChange({
                  ...side,
                  switches: on
                    ? [...side.switches, option.token]
                    : side.switches.filter((token) => token !== option.token),
                });
              }}
              label={
                <Tooltip label={option.description} multiline maw={280}>
                  <span>{option.label}</span>
                </Tooltip>
              }
            />
          ))}
        </fieldset>
      )}
    </section>
  );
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
  } | null>(null);
  const sentRequest = request && offeredOnly(request, sideOptions);
  const currentKey = sentRequest ? JSON.stringify(sentRequest) : null;

  const systems = Object.values(tiles ?? {})
    .map((t) => ({
      value: t.position,
      label: `${t.position} · ${systemName(t)}`,
    }))
    .sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { numeric: true }),
    );
  const scopes = scopesOf(tile);
  const planets = tile
    ? Object.keys(tile.planets).map((id) => ({
        value: id,
        label: planetName(id),
      }))
    : [];

  const chooseSystem = (position: string | null) => {
    const next = position ? tiles?.[position] : undefined;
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
    setCalculated({ key: currentKey, draft });
    calculate.mutate(sentRequest);
  };

  const response = calculate.data ?? null;
  const stale = !!response && calculated?.key !== currentKey;

  return (
    <div className={styles.panel}>
      <div className={styles.controls}>
        <Select
          label="System"
          size="xs"
          w={240}
          placeholder="Choose a system"
          data={systems}
          value={draft.position}
          allowDeselect={false}
          onChange={chooseSystem}
        />
        {scopes.length > 1 && (
          <SegmentedControl
            aria-label="Combat to simulate"
            size="xs"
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
            label="Planet"
            size="xs"
            w={180}
            data={planets}
            value={draft.planet}
            allowDeselect={false}
            onChange={(planet) =>
              planet &&
              update(
                withBoardUnits({ ...draft, planet }, tiles, helpers.playerFor),
              )
            }
          />
        )}
        <Button
          size="xs"
          variant="subtle"
          leftSection={<IconArrowsExchange size={14} />}
          onClick={swapSides}
        >
          Swap sides
        </Button>
        {draft.position && (
          <button
            type="button"
            className={styles.reset}
            onClick={() =>
              update(withBoardUnits(draft, tiles, helpers.playerFor))
            }
          >
            Reset units to the board
          </button>
        )}
      </div>

      {options.error && (
        <Alert color="red" title="Combat options unavailable">
          {options.error.message}
        </Alert>
      )}

      <div className={styles.sides}>
        {SIDES.map((sideKey, index) => (
          <SideColumn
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

      <div className={styles.calculate}>
        <Button
          leftSection={<IconPercentage size={16} />}
          onClick={runCalculation}
          loading={calculate.isPending}
          disabled={
            !sentRequest || options.isPlaceholderData || options.isLoading
          }
        >
          Calculate
        </Button>
        {!request && (
          <span className={styles.note}>
            {draft.position
              ? "Choose a planet to invade."
              : "Choose a system to fight in."}
          </span>
        )}
        {stale && (
          <span className={styles.note}>
            The setup changed since these odds. Calculate again to update them.
          </span>
        )}
        {calculate.isPending && !response && (
          <span className={styles.loading}>
            <Loader size="xs" /> Simulating battles…
          </span>
        )}
      </div>

      {calculate.error && (
        <Alert color="red" title="Combat odds unavailable">
          {calculate.error.message}
        </Alert>
      )}

      {response && calculated && (
        <ResultBlock
          response={response}
          draft={calculated.draft}
          stale={stale || calculate.isPending}
          helpers={helpers}
        />
      )}
    </div>
  );
}
