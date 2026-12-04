// Renderer-side AppSettings snapshot (status-rings preference and friends):
// fetched once on mount — views remount on nav, so changes made in Settings
// are picked up when the user returns. No subscription: settings never
// change under an open view except via that view's own controls.

import { useEffect, useState } from "react";
import type { AppSettings } from "../../shared/api";

export function useSettings(): AppSettings | undefined {
  const [settings, setSettings] = useState<AppSettings | undefined>(undefined);
  useEffect(() => {
    if (!window.api) return;
    void window.api.getSettings().then(setSettings);
  }, []);
  return settings;
}
