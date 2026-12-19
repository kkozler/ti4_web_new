import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { authenticatedFetch, getBotApiUrl } from "@/api/auth";
import { throwResponseError } from "@/api/fetchJson";
import type { CombatOddsRequest, CombatOddsResponse } from "./types";

/** How long the inputs must sit still before the odds are asked for. */
const DEBOUNCE_MS = 300;

type OddsCall = {
  gameName: string;
  request: CombatOddsRequest;
  signal: AbortSignal;
};

function fallbackMessage(status: number, statusText: string): string {
  if (status === 403)
    return "Only players seated in this game can run combat odds.";
  return `Failed to fetch combat odds: ${status} ${statusText}`;
}

async function postCombatOdds({
  gameName,
  request,
  signal,
}: OddsCall): Promise<CombatOddsResponse> {
  const response = await authenticatedFetch(
    getBotApiUrl(`/game/${encodeURIComponent(gameName)}/combat-odds`),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal,
    },
  );
  if (!response.ok) {
    await throwResponseError(
      response,
      fallbackMessage(response.status, response.statusText),
    );
  }
  return response.json() as Promise<CombatOddsResponse>;
}

/** The outcome of the last request that finished, keyed by what was asked. */
type Settled = { key: string; error: Error | null };

/**
 * Asks the bot for the odds of the request `requestFor` builds, once it has
 * been still for DEBOUNCE_MS. `requestFor` receives the last successful
 * response, whose switch lists the next request answers. A newer request
 * aborts the one in flight, and a response that arrives for anything but the
 * latest request is ignored. `data` is the last successful response, kept
 * while a newer one loads.
 */
export function useCombatOdds(
  gameName: string | undefined,
  requestFor: (latest: CombatOddsResponse | null) => CombatOddsRequest | null,
) {
  const { mutate } = useMutation({
    mutationKey: ["combat-odds", gameName],
    mutationFn: postCombatOdds,
    retry: false,
  });
  const [settled, setSettled] = useState<Settled | null>(null);
  const [data, setData] = useState<CombatOddsResponse | null>(null);
  const request = requestFor(data);
  const key = request ? JSON.stringify(request) : null;

  useEffect(() => {
    if (!gameName || !key) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      mutate(
        {
          gameName,
          request: JSON.parse(key) as CombatOddsRequest,
          signal: controller.signal,
        },
        {
          onSuccess: (response) => {
            if (controller.signal.aborted) return;
            setData(response);
            setSettled({ key, error: null });
          },
          onError: (error) => {
            if (controller.signal.aborted) return;
            setSettled({ key, error });
          },
        },
      );
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [gameName, key, mutate]);

  const current = settled?.key === key ? settled : null;
  return {
    data,
    error: current?.error ?? null,
    loading: !!gameName && key !== null && current === null,
  };
}
