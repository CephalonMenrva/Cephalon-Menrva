// Relic grid data for the Relics view (SPEC M6.1c): one load per mount,
// re-fetched when the inventory changes (mirrors useCompletion).

import { useEffect, useState } from "react";
import type { RelicView } from "../../shared/api";

export interface RelicState {
  loading: boolean;
  view: RelicView | null;
  /** Failure message when the view could not be loaded (e.g. the bundled
   *  relics.json is missing from the install) — shown instead of an
   *  endless spinner. */
  error: string | null;
}

export function useRelics(): RelicState {
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<RelicView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const api = window.api;
    if (!api) {
      setLoading(false);
      return;
    }
    let live = true;
    setLoading(true);
    setError(null);
    void api
      .getRelicView()
      .then((v) => {
        if (!live) return;
        setView(v);
        setLoading(false);
      })
      .catch((e: unknown) => {
        if (!live) return;
        setError(e instanceof Error ? e.message : String(e));
        setLoading(false);
      });
    const off = api.onInventoryStatus(() => setTick((t) => t + 1));
    return () => {
      live = false;
      off();
    };
  }, [tick]);

  return { loading, view, error };
}
