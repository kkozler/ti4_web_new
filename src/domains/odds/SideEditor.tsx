import type { CSSProperties, ReactNode } from "react";
import { Select } from "@/ds";
import { FactionIcon } from "@/shared/ui/FactionIcon";
import { cdnImage } from "@/entities/data/cdnImage";
import type { Tile } from "@/entities/game/types";
import type { FactionHelpers } from "@/domains/map/components/SystemDossier/useFactionHelpers";
import {
  inScope,
  type OddsDraft,
  type OddsSideDraft,
  type SideKey,
} from "./draft";
import { SIDE_LABELS, planetName } from "./labels";
import { addableUnits, type OddsUnit } from "./prefill";
import type { SideScenario } from "./scenario";
import type { CombatOddsScope, CombatOddsSideOptions } from "./types";
import { Count } from "./Count";
import { PlayToggles } from "./PlayToggles";
import { TechPicker } from "./TechPicker";
import styles from "./SideEditor.module.css";

const NONE_YET: Record<CombatOddsScope, string> = {
  SPACE: "No ships in this combat.",
  GROUND: "No ground forces in this combat.",
  CAMPAIGN: "No units in this combat.",
};

function Section({
  title,
  meta,
  changed,
  children,
}: {
  title: string;
  meta?: ReactNode;
  changed?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={styles.section}>
      <div className={styles.sectionHead}>
        <span
          className={styles.sectionTitle}
          data-changed={changed || undefined}
        >
          {title}
        </span>
        {meta !== undefined && (
          <span className={styles.sectionMeta}>{meta}</span>
        )}
      </div>
      {children}
    </div>
  );
}

/**
 * One side of the scenario, edited in place: faction, units, PDS,
 * technologies and plays. Anything that differs from the run the setup is
 * measured against carries a dot, so the player sees what the next
 * calculation will test.
 */
export function SideEditor({
  sideKey,
  side,
  draft,
  tile,
  options,
  resolved,
  basis,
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
  /** The side with its defaults resolved. */
  resolved: SideScenario;
  /** The same side in the run the setup is measured against. */
  basis: SideScenario | null;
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
  const measured = basis && basis.faction === side.faction ? basis : null;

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
  const fighting = shown.reduce((sum, unit) => sum + unit.count, 0);

  const hasPlanets = !!tile && Object.keys(tile.planets).length > 0;
  const pdsPlanet = draft.scope === "SPACE" ? null : draft.planet;
  const pdsName = pdsPlanet
    ? `PDS on ${planetName(pdsPlanet)}`
    : "PDS in the system";

  const unitChanged = (unit: OddsUnit) => {
    if (!measured) return false;
    const before = measured.units.find((u) => u.asyncId === unit.asyncId);
    const damaged = unit.sustains ? Math.min(unit.damaged, unit.count) : 0;
    return (
      (before?.count ?? 0) !== unit.count || (before?.damaged ?? 0) !== damaged
    );
  };
  const techsChanged =
    !!measured && measured.techs.join() !== resolved.techs.join();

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
          {role}
          {isViewer && <span className={styles.you}>You</span>}
        </span>
        <span className={styles.faction}>
          <FactionIcon faction={side.faction} w={20} h={20} />
          <Select
            size="xs"
            aria-label={`${role} faction`}
            className={styles.factionSelect}
            data={factions}
            value={side.faction}
            allowDeselect={false}
            onChange={(value) => value && onFaction(value)}
          />
        </span>
      </header>

      <Section title="Units" meta={`${fighting} fighting`}>
        <div className={styles.units}>
          {shown.length === 0 && !hasPlanets && (
            <span className={styles.none}>{NONE_YET[draft.scope]}</span>
          )}
          {shown.map((unit) => (
            <div
              key={unit.asyncId}
              className={styles.unit}
              data-changed={unitChanged(unit) || undefined}
              data-zero={unit.count === 0 || undefined}
            >
              <img
                className={styles.unitIcon}
                src={iconOf(unit.asyncId)}
                alt=""
              />
              <span className={styles.unitName}>{unit.name}</span>
              {unit.sustains && (
                <span className={styles.damaged}>
                  <span className={styles.damagedLabel} aria-hidden>
                    dmg
                  </span>
                  <Count
                    quiet
                    label={`Damaged ${unit.name}`}
                    value={Math.min(unit.damaged, unit.count)}
                    max={unit.count}
                    onChange={(damaged) => setUnit({ ...unit, damaged })}
                  />
                </span>
              )}
              <Count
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
            </div>
          ))}
          {hasPlanets && (
            <div
              className={styles.unit}
              data-changed={
                (!!measured && measured.pds !== resolved.pds) || undefined
              }
              data-zero={resolved.pds === 0 || undefined}
            >
              <img className={styles.unitIcon} src={iconOf("pd")} alt="" />
              <span className={styles.unitName}>
                {pdsName}
                {side.pds === null && (
                  <span className={styles.unitMeta}>board</span>
                )}
              </span>
              <Count
                label={pdsName}
                value={resolved.pds}
                max={99}
                onChange={(count) => onChange({ ...side, pds: count })}
              />
            </div>
          )}
        </div>
        {addable.length > 0 && (
          <Select
            size="xs"
            aria-label={`Add a unit to ${name}`}
            placeholder="+ Add a unit"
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
      </Section>

      {options && (
        <Section
          title="Technologies"
          changed={techsChanged}
          meta={
            side.techs === null ? (
              "as researched"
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
          <TechPicker
            techs={options.techs}
            value={resolved.techs}
            label={`${name}'s technologies`}
            onChange={(value) => onChange({ ...side, techs: value })}
          />
        </Section>
      )}

      {options && options.switches.length > 0 && (
        <Section
          title="Plays"
          meta={
            resolved.switches.length > 0 ? (
              <button
                type="button"
                className={styles.link}
                onClick={() => onChange({ ...side, switches: [] })}
              >
                {resolved.switches.length} on · clear
              </button>
            ) : (
              "none on"
            )
          }
        >
          <PlayToggles
            options={options.switches}
            value={side.switches}
            basis={measured?.switches ?? null}
            sideName={name}
            onChange={(switches) => onChange({ ...side, switches })}
          />
        </Section>
      )}
    </section>
  );
}
