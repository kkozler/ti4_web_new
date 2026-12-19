import { isFogOfWarGameId } from "@/api/useFogViewAs";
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

/**
 * Whether the viewer can run combat odds here: the bot answers only players
 * seated in the game, and never for Fog of War games.
 */
export function useCanRunOdds(gameId: string | undefined): boolean {
  const viewer = useViewerFaction();
  if (!viewer || !gameId) return false;
  return !isFogOfWarGameId(gameId);
}
