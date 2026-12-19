import { useState, type CSSProperties } from "react";
import { useParams } from "react-router-dom";
import cx from "clsx";
import {
  Alert,
  Loader,
  NumberInput,
  SegmentedControl,
  Select,
  Switch,
  Tooltip,
} from "@/ds";
import { FactionIcon } from "@/shared/ui/FactionIcon";
import { getPlanetData } from "@/entities/lookup/planets";
import { useGameData } from "@/state/useGameContext";
import { formatStat } from "../fleetMath";
import type { FactionHelpers } from "../useFactionHelpers";
import {
  addableUnits,
  buildRequest,
  defaultCampaignPlanet,
  prefillForces,
  type CombatOddsMatchup,
  type OddsForce,
  type OddsForces,
  type OddsUnit,
} from "./prefill";
import { useCombatOdds } from "./useCombatOdds";
import { useViewerFaction } from "./useViewerFaction";
import type {
  CombatOddsResponse,
  CombatOddsResult,
  CombatOddsScope,
  CombatOddsToggle,
} from "./types";
import styles from "./CombatOddsPanel.module.css";

const SCOPE_LABELS: Record<CombatOddsScope, string> = {
  SPACE: "Space combat",
  GROUND: "Ground combat",
  CAMPAIGN: "Space + invasion",
};

type SideKey = "attacker" | "defender";
type SwitchState = Record<string, boolean>;

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

/** The tokens to send: those of the latest switch list that are on, the viewer's choice first. */
function onTokens(list: CombatOddsToggle[] | undefined, chosen: SwitchState) {
  return (list ?? [])
    .filter((toggle) => chosen[toggle.token] ?? toggle.on)
    .map((toggle) => toggle.token)
    .sort();
}

function winShare(result: CombatOddsResult, side: SideKey) {
  return side === "attacker" ? result.attackerWins : result.defenderWins;
}

function OddsBar({
  result,
  matchup,
  helpers,
}: {
  result: CombatOddsResult;
  matchup: CombatOddsMatchup;
  helpers: FactionHelpers;
}) {
  const attacker = result.attackerWins;
  const draw = result.draws;
  const defender = result.defenderWins;
  const attackerName = helpers.displayName(matchup.attacker);
  const defenderName = helpers.displayName(matchup.defender);
  const segments = [
    { key: "a", className: styles.barAttacker, value: attacker },
    { key: "x", className: styles.barDraw, value: draw },
    { key: "d", className: styles.barDefender, value: defender },
  ];

  return (
    <>
      <div
        className={styles.bar}
        style={
          {
            "--a": helpers.rgb(matchup.attacker),
            "--d": helpers.rgb(matchup.defender),
          } as CSSProperties
        }
        role="img"
        aria-label={`${attackerName} wins ${percent(attacker)}, draw ${percent(draw)}, ${defenderName} wins ${percent(defender)}`}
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
          <dd>{percent(attacker)}</dd>
        </div>
        <div>
          <dt>Draw</dt>
          <dd>{percent(draw)}</dd>
        </div>
        <div>
          <dt>{defenderName} wins</dt>
          <dd>{percent(defender)}</dd>
        </div>
      </dl>
    </>
  );
}

function ResultBlock({
  response,
  loading,
  scope,
  matchup,
  viewerSide,
  helpers,
}: {
  response: CombatOddsResponse | null;
  loading: boolean;
  scope: CombatOddsScope;
  matchup: CombatOddsMatchup;
  viewerSide: SideKey | null;
  helpers: FactionHelpers;
}) {
  if (!response) {
    return loading ? (
      <div className={styles.loading}>
        <Loader size="sm" />
        Simulating battles…
      </div>
    ) : null;
  }
  const { result, baseline } = response;

  return (
    <section
      className={cx(styles.result, loading && styles.stale)}
      aria-busy={loading}
      aria-live="polite"
    >
      <OddsBar result={result} matchup={matchup} helpers={helpers} />
      {baseline && viewerSide && (
        <div className={styles.delta}>
          Your win chance: {percent(winShare(baseline, viewerSide))} →{" "}
          {percent(winShare(result, viewerSide))}
        </div>
      )}
      <dl className={styles.legend}>
        <div>
          <dt>Expected survivors</dt>
          <dd>
            {helpers.displayName(matchup.attacker)}{" "}
            {formatStat(result.expectedAttackerSurvivors)} ·{" "}
            {helpers.displayName(matchup.defender)}{" "}
            {formatStat(result.expectedDefenderSurvivors)}
          </dd>
        </div>
        {scope !== "SPACE" && result.planetTaken !== null && (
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
    </section>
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
  side,
  force,
  isViewer,
  helpers,
  addable,
  onChange,
}: {
  side: SideKey;
  force: OddsForce;
  isViewer: boolean;
  helpers: FactionHelpers;
  addable: OddsUnit[];
  onChange: (force: OddsForce) => void;
}) {
  const name = helpers.displayName(force.faction);
  return (
    <section
      className={styles.side}
      aria-label={`${side === "attacker" ? "Attacker" : "Defender"}: ${name}`}
    >
      <header className={styles.sideHead}>
        <FactionIcon faction={force.faction} w={16} h={16} />
        <b>{name}</b>
        <span className={styles.label}>
          {side === "attacker" ? "Attacker" : "Defender"}
          {isViewer ? " · you" : ""}
        </span>
      </header>
      {force.units.length === 0 && (
        <span className={styles.none}>No units for this combat</span>
      )}
      {force.units.map((unit) => (
        <UnitInputs
          key={unit.asyncId}
          unit={unit}
          onChange={(next) =>
            onChange({
              ...force,
              units: force.units.map((u) =>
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
                ...force,
                units: [...force.units, { ...unit, count: 1 }],
              });
            }
          }}
        />
      )}
    </section>
  );
}

function SwitchGroup({
  legend,
  list,
  chosen,
  dropped,
  onToggle,
}: {
  legend: string;
  list: CombatOddsToggle[];
  chosen: SwitchState;
  dropped: Set<string>;
  onToggle: (token: string, on: boolean) => void;
}) {
  if (list.length === 0) return null;
  return (
    <fieldset className={styles.switchGroup}>
      <legend className={styles.label}>{legend}</legend>
      {list.map((toggle) => {
        const isDropped = dropped.has(toggle.token);
        return (
          <Switch
            key={toggle.token}
            size="xs"
            checked={chosen[toggle.token] ?? toggle.on}
            onChange={(event) =>
              onToggle(toggle.token, event.currentTarget.checked)
            }
            label={
              <Tooltip label={toggle.description} multiline maw={280}>
                <span className={cx(isDropped && styles.dropped)}>
                  {toggle.label}
                  {isDropped && (
                    <span className={styles.srOnly}>
                      {" "}
                      (not applied to this battle)
                    </span>
                  )}
                </span>
              </Tooltip>
            }
          />
        );
      })}
    </fieldset>
  );
}

/** Dropped tokens the switch lists no longer name, so they still read as not applied. */
function UnlistedDropped({ response }: { response: CombatOddsResponse }) {
  const listed = new Set(
    [...response.toggles, ...response.assumptions].map(
      (toggle) => toggle.token,
    ),
  );
  const unlisted = response.dropped.filter((token) => !listed.has(token));
  if (unlisted.length === 0) return null;
  return (
    <p className={styles.note}>
      Not applied:{" "}
      {unlisted.map((token, index) => (
        <span key={token}>
          {index > 0 && ", "}
          <s>{token}</s>
        </span>
      ))}
    </p>
  );
}

function Modelled({
  modelled,
  matchup,
  helpers,
}: {
  modelled: CombatOddsResponse["modelled"];
  matchup: CombatOddsMatchup;
  helpers: FactionHelpers;
}) {
  const sides = [
    { faction: matchup.attacker, items: modelled.attacker },
    { faction: matchup.defender, items: modelled.defender },
  ].filter((side) => side.items.length > 0);
  return (
    <details className={styles.unmodeled}>
      <summary>What the simulation includes</summary>
      {sides.map((side) => (
        <p key={side.faction}>
          {helpers.displayName(side.faction)}: {side.items.join(", ")}
        </p>
      ))}
      <p>
        Unit stats, researched technologies, unlocked leaders, relics and
        declared modifiers are included. Some abilities the bot resolves through
        its own buttons are left out, and nobody retreats.
      </p>
    </details>
  );
}

/**
 * Combat odds from the bot's simulator for one fight, prefilled from the
 * board. Each side's units can be edited; the requester's own switches and
 * assumptions about the opponent come back with the first response and are
 * sent with every later one.
 */
export function CombatOddsPanel({
  matchup,
  helpers,
}: {
  matchup: CombatOddsMatchup;
  helpers: FactionHelpers;
}) {
  const gameData = useGameData();
  const { mapid } = useParams<{ mapid: string }>();
  const viewer = useViewerFaction();
  const tile = gameData?.tiles?.[matchup.position];
  const [scope, setScope] = useState<CombatOddsScope>(matchup.scopes[0]);
  const [campaignPlanet, setCampaignPlanet] = useState<string | null>(() =>
    tile
      ? defaultCampaignPlanet(tile, matchup.defender, helpers.playerFor)
      : null,
  );
  const [edits, setEdits] = useState<Record<string, OddsForces>>({});
  const [mine, setMine] = useState<SwitchState>({});
  const [assumed, setAssumed] = useState<SwitchState>({});

  const planetId =
    scope === "SPACE" ? null : (matchup.planet ?? campaignPlanet);
  const forcesKey = `${scope}:${planetId ?? ""}`;
  const forces =
    edits[forcesKey] ??
    prefillForces(gameData?.tiles, matchup, scope, planetId, helpers.playerFor);
  const viewerSide: SideKey | null =
    viewer === matchup.attacker
      ? "attacker"
      : viewer === matchup.defender
        ? "defender"
        : null;

  const { data, error, loading } = useCombatOdds(
    gameData?.gameName ?? mapid,
    (latest) =>
      buildRequest(
        matchup,
        scope,
        planetId,
        forces,
        onTokens(latest?.toggles, mine),
        onTokens(latest?.assumptions, assumed),
      ),
  );

  const setSide = (side: SideKey, force: OddsForce) =>
    setEdits((prev) => ({
      ...prev,
      [forcesKey]: { ...forces, [side]: force },
    }));
  const resetForces = () =>
    setEdits((prev) => {
      const { [forcesKey]: _edited, ...rest } = prev;
      return rest;
    });

  const planetChoices =
    scope === "CAMPAIGN" && !matchup.planet && tile
      ? Object.keys(tile.planets).map((id) => ({
          value: id,
          label: getPlanetData(id)?.name ?? id,
        }))
      : [];
  const dropped = new Set(data?.dropped ?? []);

  return (
    <div className={styles.panel}>
      {(matchup.scopes.length > 1 || planetChoices.length > 1) && (
        <div className={styles.controls}>
          {matchup.scopes.length > 1 && (
            <SegmentedControl
              aria-label="Combat to simulate"
              size="xs"
              value={scope}
              onChange={(value) => setScope(value as CombatOddsScope)}
              data={matchup.scopes.map((value) => ({
                value,
                label: SCOPE_LABELS[value],
              }))}
            />
          )}
          {planetChoices.length > 1 && (
            <Select
              aria-label="Planet to invade"
              size="xs"
              w={180}
              data={planetChoices}
              value={campaignPlanet}
              allowDeselect={false}
              onChange={(value) => value && setCampaignPlanet(value)}
            />
          )}
        </div>
      )}

      {error && (
        <Alert color="red" title="Combat odds unavailable">
          {error.message}
        </Alert>
      )}

      <ResultBlock
        response={data}
        loading={loading}
        scope={scope}
        matchup={matchup}
        viewerSide={viewerSide}
        helpers={helpers}
      />

      <div className={styles.sides}>
        {(["attacker", "defender"] as const).map((side) => (
          <SideColumn
            key={side}
            side={side}
            force={forces[side]}
            isViewer={viewerSide === side}
            helpers={helpers}
            addable={addableUnits(
              helpers.playerFor(forces[side].faction),
              scope,
              forces[side].units,
            )}
            onChange={(force) => setSide(side, force)}
          />
        ))}
      </div>
      {edits[forcesKey] && (
        <button type="button" className={styles.reset} onClick={resetForces}>
          Reset units to the board
        </button>
      )}

      {data && (
        <>
          <div className={styles.switches}>
            <SwitchGroup
              legend="Mine"
              list={data.toggles}
              chosen={mine}
              dropped={dropped}
              onToggle={(token, on) =>
                setMine((prev) => ({ ...prev, [token]: on }))
              }
            />
            <SwitchGroup
              legend="Assume opponent"
              list={data.assumptions}
              chosen={assumed}
              dropped={dropped}
              onToggle={(token, on) =>
                setAssumed((prev) => ({ ...prev, [token]: on }))
              }
            />
          </div>
          <UnlistedDropped response={data} />
          <Modelled
            modelled={data.modelled}
            matchup={matchup}
            helpers={helpers}
          />
        </>
      )}
    </div>
  );
}
