// Shared completion data for the checklist views (SPEC M4.2-M4.5): one load
// per mount, re-fetched whenever the inventory status changes (import/refresh).
// Also carries the M6.8 crafting-usage payload (fetched once per mount; it
// depends on the app run, not the inventory — stages resolve in the views).

import { useCallback, useEffect, useState } from "react";
import type { ChecklistEntry, CompletionSummary, CraftingUsage } from "../../shared/api";

export interface CompletionState {
  loading: boolean;
  summary: CompletionSummary | null;
  entries: ChecklistEntry[];
  /** User-excluded items (newest first) for the Excluded view; Restore is
   *  toggleExclude() again — setCompletionExclude flips membership. */
  excluded: ChecklistEntry[];
  /** Weapon -> crafting-ingredient edges; null until loaded (or on failure). */
  usage: CraftingUsage | null;
  reload(): void;
  togglePin(uniqueName: string): Promise<void>;
  toggleExclude(uniqueName: string): Promise<void>;
}

export function useCompletion(): CompletionState {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<CompletionSummary | null>(null);
  const [entries, setEntries] = useState<ChecklistEntry[]>([]);
  const [excluded, setExcluded] = useState<ChecklistEntry[]>([]);
  const [usage, setUsage] = useState<CraftingUsage | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const api = window.api;
    if (!api) {
      setLoading(false);
      return;
    }
    let live = true;
    setLoading(true);
    void Promise.all([
      api.getCompletionSummary(),
      api.getCompletionChecklist(),
      api.getCompletionExcluded(),
    ]).then(([s, rows, hidden]) => {
      if (!live) return;
      setSummary(s);
      setEntries(rows);
      setExcluded(hidden);
      setLoading(false);
    });
    const off = api.onInventoryStatus(() => setTick((t) => t + 1));
    return () => {
      live = false;
      off();
    };
  }, [tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);

  // M6.8: one usage fetch per mount; a failure just means no warnings.
  useEffect(() => {
    const request = window.api?.getCraftingUsage?.();
    if (!request) return;
    let live = true;
    void request
      .then((u) => {
        if (live) setUsage(u);
      })
      .catch(() => {
        /* offline + no bundled file: warnings stay hidden */
      });
    return () => {
      live = false;
    };
  }, []);

  const togglePin = useCallback(async (uniqueName: string): Promise<void> => {
    if (!window.api) return;
    await window.api.setCompletionPin(uniqueName);
    setTick((t) => t + 1);
  }, []);

  const toggleExclude = useCallback(async (uniqueName: string): Promise<void> => {
    if (!window.api) return;
    await window.api.setCompletionExclude(uniqueName);
    setTick((t) => t + 1);
  }, []);

  return { loading, summary, entries, excluded, usage, reload, togglePin, toggleExclude };
}
