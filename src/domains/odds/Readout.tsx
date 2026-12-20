import type { CSSProperties } from "react";
import cx from "clsx";
import { formatStat } from "@/domains/map/components/SystemDossier/fleetMath";
import type { FactionHelpers } from "@/domains/map/components/SystemDossier/useFactionHelpers";
import { SIDES, type OddsDraft, type SideKey } from "./draft";
import { kindOf, visibleTriplet } from "./fleet";
import { percent } from "./labels";
import type { CombatOddsResponse, CombatOddsSideOptions } from "./types";
import styles from "./Readout.module.css";

/**
 * What else the last calculation says, laid out across the battle line:
 * each side's numbers on its own side of a centred label, the cards each
 * side had in play, and what the simulation does and does not model.
 */
export function Readout({
  response,
  draft,
  sideOptions,
  helpers,
  stale,
  caption,
}: {
  response: CombatOddsResponse;
  /** The setup the odds were calculated for. */
  draft: OddsDraft;
  sideOptions: CombatOddsSideOptions[] | null;
  helpers: FactionHelpers;
  stale: boolean;
  /** Names the battle the odds are for. */
  caption: string;
}) {
  const { result } = response;
  const playsOf = (side: SideKey) => {
    const switches = sideOptions?.[SIDES.indexOf(side)].switches ?? [];
    return draft[side].switches
      .filter((token) => !response.dropped[side].includes(token))
      .map(
        (token) =>
          switches.find((s) => s.token === token) ?? {
            token,
            label: token,
            kind: "OTHER" as const,
            description: "",
          },
      );
  };
  const anyPlays = SIDES.some((side) => playsOf(side).length > 0);

  return (
    <section
      className={cx(styles.readout, stale && styles.stale)}
      aria-label="Battle details"
      style={
        {
          "--a": visibleTriplet(helpers.rgb(draft.attacker.faction)),
          "--d": visibleTriplet(helpers.rgb(draft.defender.faction)),
        } as CSSProperties
      }
    >
      <p className={styles.caption}>
        {caption}
        <span className={styles.iterations}>
          {result.iterations.toLocaleString()} battles
        </span>
      </p>
      <dl className={styles.ledger}>
        <div className={styles.row}>
          <dd className={styles.att}>
            {formatStat(result.expectedAttackerSurvivors)}
          </dd>
          <dt>Units left</dt>
          <dd className={styles.def}>
            {formatStat(result.expectedDefenderSurvivors)}
          </dd>
        </div>
        {draft.scope !== "SPACE" && result.planetTaken !== null && (
          <div className={styles.row}>
            <dd className={styles.att}>{percent(result.planetTaken)}</dd>
            <dt>Planet taken</dt>
            <dd className={styles.def} aria-hidden />
          </div>
        )}
      </dl>

      {anyPlays && (
        <div className={styles.played}>
          {SIDES.map((side) => (
            <ul
              key={side}
              className={cx(styles.playedSide, styles[side])}
              aria-label={`${helpers.displayName(draft[side].faction)} played`}
            >
              {playsOf(side).map((play) => (
                <li
                  key={play.token}
                  style={
                    {
                      "--kc": `var(${kindOf(play.kind).signal})`,
                    } as CSSProperties
                  }
                >
                  {play.label}
                </li>
              ))}
            </ul>
          ))}
        </div>
      )}

      <Modelled
        response={response}
        draft={draft}
        sideOptions={sideOptions}
        helpers={helpers}
      />
    </section>
  );
}

function Modelled({
  response,
  draft,
  sideOptions,
  helpers,
}: {
  response: CombatOddsResponse;
  draft: OddsDraft;
  sideOptions: CombatOddsSideOptions[] | null;
  helpers: FactionHelpers;
}) {
  const labelOf = (side: SideKey, token: string) =>
    sideOptions?.[SIDES.indexOf(side)].switches.find((s) => s.token === token)
      ?.label ?? token;
  const dropped = SIDES.flatMap((side) =>
    response.dropped[side].map(
      (token) =>
        `${labelOf(side, token)} (${helpers.displayName(draft[side].faction)})`,
    ),
  );
  return (
    <details className={styles.modelled}>
      <summary>
        What the simulation includes
        {dropped.length > 0 && (
          <span className={styles.droppedCount}>
            {dropped.length} not applied
          </span>
        )}
      </summary>
      <div className={styles.modelledBody}>
        {SIDES.filter((side) => response.modelled[side].length > 0).map(
          (side) => (
            <p key={side}>
              <b>{helpers.displayName(draft[side].faction)}</b>{" "}
              {response.modelled[side].join(", ")}
            </p>
          ),
        )}
        {dropped.length > 0 && (
          <p className={styles.dropped}>
            <b>Not applied</b> {dropped.join(", ")}
          </p>
        )}
        <p>
          Unit stats, the technologies chosen here, unlocked leaders, relics and
          declared modifiers are included. Some abilities the bot resolves
          through its own buttons are left out, and nobody retreats.
        </p>
      </div>
    </details>
  );
}
