import { useState } from "react";
import cx from "clsx";
import { Tooltip } from "@/ds";
import { IconPercentage } from "@tabler/icons-react";
import { AppModal } from "@/shared/ui/AppModal";
import { FactionIcon } from "@/shared/ui/FactionIcon";
import type { FactionHelpers } from "../useFactionHelpers";
import { CombatOddsPanel } from "./CombatOddsPanel";
import type { CombatOddsMatchup } from "./prefill";
import { useViewerFaction } from "./useViewerFaction";
import dossierStyles from "../SystemDossier.module.css";

/**
 * Opens the combat odds panel for a fight. Only a player seated in the game
 * who is one of the fight's two sides sees it; everyone else keeps the
 * battle calculator links beside it. `variant` matches the neighbour it sits
 * next to: the quiet icon link of a band or row, or a footer button.
 */
export function OddsLink({
  matchup,
  helpers,
  variant = "icon",
  className,
}: {
  matchup: CombatOddsMatchup | null;
  helpers: FactionHelpers;
  variant?: "icon" | "button";
  className?: string;
}) {
  const viewer = useViewerFaction();
  const [opened, setOpened] = useState(false);
  if (!matchup || !viewer) return null;
  if (viewer !== matchup.attacker && viewer !== matchup.defender) return null;

  const attacker = helpers.displayName(matchup.attacker);
  const defender = helpers.displayName(matchup.defender);
  const title = `Odds of ${attacker} attacking ${defender}, simulated by the bot`;

  return (
    <>
      {variant === "icon" ? (
        <Tooltip label={title} multiline maw={260}>
          <button
            type="button"
            className={cx(dossierStyles.calcLink, className)}
            aria-label={title}
            aria-haspopup="dialog"
            onClick={() => setOpened(true)}
          >
            <IconPercentage size={14} aria-hidden />
          </button>
        </Tooltip>
      ) : (
        <button
          type="button"
          className={cx(dossierStyles.btn, className)}
          title={title}
          aria-haspopup="dialog"
          onClick={() => setOpened(true)}
        >
          <IconPercentage size={13} aria-hidden />
          Odds
          <FactionIcon faction={matchup.attacker} w={14} h={14} />
          <span className={dossierStyles.versus}>vs</span>
          <FactionIcon faction={matchup.defender} w={14} h={14} />
        </button>
      )}
      <AppModal
        opened={opened}
        onClose={() => setOpened(false)}
        title={`Combat odds · ${attacker} vs ${defender} · ${matchup.position}`}
        size={640}
      >
        {opened && <CombatOddsPanel matchup={matchup} helpers={helpers} />}
      </AppModal>
    </>
  );
}
