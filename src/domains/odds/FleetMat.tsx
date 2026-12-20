import type { CSSProperties } from "react";
import { Select } from "@/ds";
import { FactionIcon } from "@/shared/ui/FactionIcon";
import type { Tile } from "@/entities/game/types";
import { RailLabel } from "@/domains/objectives/components/RailLabel";
import type { FactionHelpers } from "@/domains/map/components/SystemDossier/useFactionHelpers";
import type { OddsDraft, OddsSideDraft, SideKey } from "./draft";
import {
  fightingCount,
  fleetUnits,
  unitImage,
  visibleTriplet,
  withUnit,
} from "./fleet";
import { SIDE_LABELS, planetName } from "./labels";
import { boardPds } from "./prefill";
import type { CombatOddsScope, CombatOddsSideOptions } from "./types";
import { PlayHand } from "./PlayHand";
import { TechPicker } from "./TechPicker";
import { UnitTile, UnitTray } from "./UnitTray";
import styles from "./FleetMat.module.css";

const FORCES: Record<CombatOddsScope, string> = {
  SPACE: "Fleet",
  GROUND: "Ground forces",
  CAMPAIGN: "Forces",
};

const NONE_YET: Record<CombatOddsScope, string> = {
  SPACE: "No ships",
  GROUND: "No ground forces",
  CAMPAIGN: "No units",
};

/**
 * One side's half of the table: who sits there, the plastic they commit,
 * the cards they flip into play and the technologies they fight with. The
 * defender's mat mirrors the attacker's so both fleets face the battle line.
 */
export function FleetMat({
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
  const units = fleetUnits(
    side,
    draft.scope,
    helpers.playerFor(side.faction),
    options,
  );
  const fighting = fightingCount(units);

  const hasPlanets = !!tile && Object.keys(tile.planets).length > 0;
  const pdsPlanet = draft.scope === "SPACE" ? null : draft.planet;
  const pds =
    side.pds ?? boardPds(tile, pdsPlanet, side.faction, helpers.playerFor);

  const researched =
    options?.techs.filter((tech) => tech.researched).map((tech) => tech.id) ??
    [];
  const techs = side.techs ?? researched;
  const offered = new Set(options?.switches.map((s) => s.token) ?? []);
  const inPlay = side.switches.filter((token) => offered.has(token)).length;

  return (
    <section
      className={styles.mat}
      data-side={sideKey}
      aria-label={`${role}: ${name}`}
      style={
        { "--pc": visibleTriplet(helpers.rgb(side.faction)) } as CSSProperties
      }
    >
      <header className={styles.head}>
        <FactionIcon
          faction={side.faction}
          w={40}
          h={40}
          className={styles.emblem}
        />
        <div className={styles.who}>
          <span className={styles.role}>
            <span className={styles.roleName}>{role}</span>
            {isViewer && <span className={styles.you}>You</span>}
          </span>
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
        <RailLabel
          rule
          meta={
            fighting > 0 ? `${fighting} in the fight` : NONE_YET[draft.scope]
          }
        >
          {FORCES[draft.scope]}
        </RailLabel>
        {units.length === 0 && !hasPlanets ? (
          <span className={styles.none}>
            {name} has nothing that fights in this combat.
          </span>
        ) : (
          <UnitTray
            units={units}
            colorAlias={colorAlias}
            split={draft.scope === "CAMPAIGN"}
            label={`${name}'s ${FORCES[draft.scope].toLowerCase()}`}
            onUnit={(unit) => onChange(withUnit(side, unit))}
            extra={
              hasPlanets && (
                <UnitTile
                  unit={{
                    asyncId: "pd",
                    name: pdsPlanet ? `PDS on ${planetName(pdsPlanet)}` : "PDS",
                    count: pds,
                    damaged: 0,
                    sustains: false,
                    ship: false,
                    groundForce: false,
                  }}
                  image={unitImage(colorAlias, "pd")}
                  note={side.pds === null ? "As on board" : "Set here"}
                  onCount={(count) => onChange({ ...side, pds: count })}
                />
              )
            }
          />
        )}
      </div>

      {options && options.switches.length > 0 && (
        <div className={styles.section}>
          <RailLabel
            rule
            meta={
              inPlay > 0 ? (
                <>
                  {inPlay} in play
                  <button
                    type="button"
                    className={styles.link}
                    onClick={() => onChange({ ...side, switches: [] })}
                  >
                    Pick up all
                  </button>
                </>
              ) : (
                "Tap a card to play it"
              )
            }
          >
            Plays
          </RailLabel>
          <PlayHand
            options={options.switches}
            value={side.switches}
            sideName={name}
            onChange={(switches) => onChange({ ...side, switches })}
          />
        </div>
      )}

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
    </section>
  );
}
