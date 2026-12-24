// Renderer-side UpdateStatus snapshot (M6.4 auto-update): fetched once on
// mount and kept live via the main-process push, so the sidebar's update
// arrow and any other consumer always agree with the updater. Settings keeps
// its own copy because its buttons also seed state from the invoke result.

import { useEffect, useState } from "react";
import type { UpdateStatus } from "../../shared/api";

export function useUpdateStatus(): UpdateStatus | null {
  const [update, setUpdate] = useState<UpdateStatus | null>(null);
  useEffect(() => {
    if (!window.api) return;
    void window.api.getUpdateStatus().then(setUpdate);
    return window.api.onUpdateStatus(setUpdate);
  }, []);
  return update;
}
