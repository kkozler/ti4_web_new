import { useSecretHandAccess } from "@/domains/game-shell/components/SecretHand/useSecretHandAccess";
import { useGameData } from "@/state/useGameContext";

/** The faction of the signed-in viewer's seat in this game, or null when they are not seated. */
export function useViewerFaction(): string | null {
  const { userDiscordId, canViewSecretHand } = useSecretHandAccess();
  const gameData = useGameData();
  if (!canViewSecretHand) return null;
  return (
    gameData?.playerData.find((player) => player.discordId === userDiscordId)
      ?.faction ?? null
  );
}
