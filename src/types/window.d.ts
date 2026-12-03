import type { WfcApi } from "../../shared/api";

declare global {
  interface Window {
    /** Typed IPC bridge exposed by main/preload.ts (sandboxed context). */
    api?: WfcApi;
  }
}

export {};
