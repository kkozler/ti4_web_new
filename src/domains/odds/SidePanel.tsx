import type { CSSProperties, ReactNode } from "react";
import { NumberInput, Select } from "@/ds";
import { FactionIcon } from "@/shared/ui/FactionIcon";
import { cdnImage } from "@/entities/data/cdnImage";
import type { Tile } from "@/entities/game/types";
import { RailLabel } from "@/domains/objectives/components/RailLabel";
import type { FactionHelpers } from "@/domains/map/components/SystemDossier/useFactionHelpers";
import {
  inScope,
  type OddsDraft,
  type OddsSideDraft,
  type SideKey,
} from "./draft";
import { SIDE_LABELS, planetName } from "./labels";
import { addableUnits, boardPds, type OddsUnit } from "./prefill";
import type { CombatOddsScope, CombatOddsSideOptions } from "./types";
import { TechPicker } from "./TechPicker";
import { PlaysList } from "./PlaysList";
import styles from "./SidePanel.module.css";

const NONE_YET: Record<CombatOddsScope, string> = {
  SPACE: "ships",
  GROUND: "ground forces",
  CAMPAIGN: "units",
};

const toCount = (value: number | string) =>
  Math.max(0, Math.floor(Number(value) || 0));

/** A stepper whose visible label is the row it sits in. */
function Stepper({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <NumberInput
      className={styles.stepper}
      label={<span className={styles.srOnly}>{label}</span>}
      value={value}
      min={0}
      max={max}
      size="xs"
      onChange={(next) => onChange(Math.min(toCount(next), max))}
    />
  );
}

function UnitRow({
  icon,
  name,
  children,
}: {
  icon: string;
  name: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.unitRow}>
      <span className={styles.unitName}>
        <img className={styles.unitIcon} src={icon} alt="" />
        <span>{name}</span>
      </span>
      {children}
    </div>
  );
}

/**
 * One side of the combat: who fights, with which units, technologies and
 * plays. The panel is keyed to the side's player colour, the way the system
 * dossier keys a force row.
 */
export function SidePanel({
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
  factions: { value: string; label: string }[];
  helpers: FactionHelpers;
  onChange: (side: OddsSideDraft) => void;
  onFaction: (faction: string) => void;
}) {
  const name = helpers.displayName(side.faction);
  const role = SIDE_LABELS[sideKey];
  const colorAlias = helpers.colorAlias(side.faction);
  const iconOf = (asyncId: string) =>
    cdnImage(`/units/${colorAlias}_${asyncId}.png`);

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
  const anySustains = shown.some((unit) => unit.sustains);
  const fighting = shown.reduce((sum, unit) => sum + unit.count, 0);

  const hasPlanets = !!tile && Object.keys(tile.planets).length > 0;
  const pdsPlanet = draft.scope === "SPACE" ? null : draft.planet;
  const pds =
    side.pds ?? boardPds(tile, pdsPlanet, side.faction, helpers.playerFor);
  const pdsName = pdsPlanet
    ? `PDS on ${planetName(pdsPlanet)}`
    : "PDS in the system";

  const researched =
    options?.techs.filter((tech) => tech.researched).map((tech) => tech.id) ??
    [];
  const techs = side.techs ?? researched;
  const switchesOn = options
    ? side.switches.filter((token) =>
        options.switches.some((option) => option.token === token),
      ).length
    : 0;

  const setUnit = (next: OddsUnit) =>
    onChange({
      ...side,
      units: side.units.map((u) => (u.asyncId === next.asyncId ? next : u)),
    });

  return (
    <section
      className={styles.side}
      aria-label={`${role}: ${name}`}
      style={{ "--pc": helpers.rgb(side.faction) } as CSSProperties}
    >
      <header className={styles.head}>
        <span className={styles.role}>
          <span className={styles.roleName}>{role}</span>
          {isViewer && <span className={styles.you}>You</span>}
        </span>
        <div className={styles.faction}>
          <FactionIcon faction={side.faction} w={22} h={22} />
          <Select
            aria-label={`${role} faction`}
            className={styles.factionSelect}
            data={factions}
            value={side.faction}
            allowDeselect={false}
            onChange={(value) => value && onFaction(value)}
          />
        </div>
      </header>

      <div className={styles.section}>
        <RailLabel rule meta={`${fighting} fighting`}>
          Units
        </RailLabel>
        {shown.length === 0 && (
          <span className={styles.none}>
            No {NONE_YET[draft.scope]} in this combat yet. Add some below.
          </span>
        )}
        {(shown.length > 0 || hasPlanets) && (
          <div className={styles.units} data-damaged={anySustains || undefined}>
            <div className={styles.unitHead} aria-hidden>
              <span />
              <span>Count</span>
              {anySustains && <span>Damaged</span>}
            </div>
            {shown.map((unit) => (
              <UnitRow
                key={unit.asyncId}
                icon={iconOf(unit.asyncId)}
                name={unit.name}
              >
                <Stepper
                  label={`${unit.name} count`}
                  value={unit.count}
                  max={99}
                  onChange={(count) =>
                    setUnit({
                      ...unit,
                      count,
                      damaged: Math.min(unit.damaged, count),
                    })
                  }
                />
                {unit.sustains ? (
                  <Stepper
                    label={`Damaged ${unit.name}`}
                    value={unit.damaged}
                    max={unit.count}
                    onChange={(damaged) => setUnit({ ...unit, damaged })}
                  />
                ) : (
                  anySustains && <span />
                )}
              </UnitRow>
            ))}
            {hasPlanets && (
              <UnitRow icon={iconOf("pd")} name={pdsName}>
                <Stepper
                  label={pdsName}
                  value={pds}
                  max={99}
                  onChange={(count) => onChange({ ...side, pds: count })}
                />
                {anySustains && <span />}
              </UnitRow>
            )}
          </div>
        )}
        {addable.length > 0 && (
          <Select
            aria-label={`Add a unit to ${name}`}
            placeholder="Add a unit…"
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
      </div>

      {options && (
        <div className={styles.section}>
          <RailLabel
            rule
            meta={
              side.techs === null ? (
                "As researched"
              ) : (
                <button
                  type="button"
                  className={styles.link}
                  onClick={() => onChange({ ...side, techs: null })}
                >
                  Use researched
                </button>
              )
            }
          >
            Technologies
          </RailLabel>
          <TechPicker
            techs={options.techs}
            value={techs}
            label={`${name}'s technologies`}
            onChange={(value) => onChange({ ...side, techs: value })}
          />
        </div>
      )}

      {options && options.switches.length > 0 && (
        <div className={styles.section}>
          <RailLabel
            rule
            meta={
              switchesOn > 0 ? (
                <>
                  {switchesOn} on
                  <button
                    type="button"
                    className={styles.link}
                    onClick={() => onChange({ ...side, switches: [] })}
                  >
                    Turn all off
                  </button>
                </>
              ) : (
                "None on"
              )
            }
          >
            Plays
          </RailLabel>
          <PlaysList
            options={options.switches}
            value={side.switches}
            sideName={name}
            onChange={(switches) => onChange({ ...side, switches })}
          />
        </div>
      )}
    </section>
  );
}
