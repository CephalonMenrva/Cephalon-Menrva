// Shared completion data for the checklist views (SPEC M4.2-M4.5): one load
// per mount, re-fetched whenever the inventory status changes (import/refresh).

import { useCallback, useEffect, useState } from "react";
import type { ChecklistEntry, CompletionSummary } from "../../shared/api";

export interface CompletionState {
  loading: boolean;
  summary: CompletionSummary | null;
  entries: ChecklistEntry[];
  reload(): void;
  togglePin(uniqueName: string): Promise<void>;
  toggleExclude(uniqueName: string): Promise<void>;
}

export function useCompletion(): CompletionState {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<CompletionSummary | null>(null);
  const [entries, setEntries] = useState<ChecklistEntry[]>([]);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const api = window.api;
    if (!api) {
      setLoading(false);
      return;
    }
    let live = true;
    setLoading(true);
    void Promise.all([api.getCompletionSummary(), api.getCompletionChecklist()]).then(
      ([s, rows]) => {
        if (!live) return;
        setSummary(s);
        setEntries(rows);
        setLoading(false);
      },
    );
    const off = api.onInventoryStatus(() => setTick((t) => t + 1));
    return () => {
      live = false;
      off();
    };
  }, [tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);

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

  return { loading, summary, entries, reload, togglePin, toggleExclude };
}
