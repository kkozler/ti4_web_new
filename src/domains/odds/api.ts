import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { authenticatedFetch, getBotApiUrl } from "@/api/auth";
import { throwResponseError } from "@/api/fetchJson";
import type {
  CombatOddsOptions,
  CombatOddsRequest,
  CombatOddsResponse,
} from "./types";

function fallbackMessage(status: number, statusText: string): string {
  if (status === 403)
    return "Only players seated in this game can run combat odds.";
  return `Combat odds failed: ${status} ${statusText}`;
}

async function post<T>(
  gameName: string,
  path: string,
  request: CombatOddsRequest,
): Promise<T> {
  const response = await authenticatedFetch(
    getBotApiUrl(`/game/${encodeURIComponent(gameName)}/combat-odds${path}`),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    },
  );
  if (!response.ok) {
    await throwResponseError(
      response,
      fallbackMessage(response.status, response.statusText),
    );
  }
  return response.json() as Promise<T>;
}

/**
 * Each side's technology catalogue and switches for the scenario. Only the
 * fields the options depend on go in the key, so editing unit counts does
 * not refetch them.
 */
export function useCombatOddsOptions(
  gameName: string,
  request: CombatOddsRequest | null,
) {
  const key = request && {
    position: request.position,
    planet: request.planet,
    scope: request.scope,
    attacker: [request.attacker.faction, request.attacker.techs],
    defender: [request.defender.faction, request.defender.techs],
  };
  return useQuery({
    queryKey: ["combat-odds-options", gameName, key],
    queryFn: () => post<CombatOddsOptions>(gameName, "/options", request!),
    enabled: !!request,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: false,
  });
}

/** Runs the simulation; only the Calculate button calls it. */
export function useCalculateCombatOdds(gameName: string) {
  return useMutation({
    mutationKey: ["combat-odds", gameName],
    mutationFn: (request: CombatOddsRequest) =>
      post<CombatOddsResponse>(gameName, "", request),
    retry: false,
  });
}
