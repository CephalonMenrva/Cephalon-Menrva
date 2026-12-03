// Relic grid data for the Relics view (SPEC M6.1c): one load per mount,
// re-fetched when the inventory changes (mirrors useCompletion).

import { useEffect, useState } from "react";
import type { RelicView } from "../../shared/api";

export interface RelicState {
  loading: boolean;
  view: RelicView | null;
}

export function useRelics(): RelicState {
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<RelicView | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const api = window.api;
    if (!api) {
      setLoading(false);
      return;
    }
    let live = true;
    setLoading(true);
    void api.getRelicView().then((v) => {
      if (!live) return;
      setView(v);
      setLoading(false);
    });
    const off = api.onInventoryStatus(() => setTick((t) => t + 1));
    return () => {
      live = false;
      off();
    };
  }, [tick]);

  return { loading, view };
}
