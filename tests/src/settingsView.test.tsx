/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import SettingsView from "../../src/views/SettingsView";
import type { AppSettings, InventoryStatus, WfcApi } from "../../shared/api";

afterEach(cleanup);

let settings: AppSettings;
let refreshQueue: InventoryStatus[];
const calls: string[] = [];

function installApi() {
  settings = { scanConsent: false, refreshMinutes: 10 };
  refreshQueue = [];
  const api: Partial<WfcApi> = {
    getInventoryStatus: async () => ({ kind: "none" }),
    getSettings: async () => settings,
    setSettings: async (patch) => {
      calls.push(`set:${JSON.stringify(patch)}`);
      settings = { ...settings, ...patch };
      return settings;
    },
    refreshInventory: async () => refreshQueue.shift() ?? { kind: "none" },
    onInventoryStatus: () => () => {},
  };
  Object.defineProperty(window, "api", { value: api, configurable: true });
}

beforeEach(() => {
  calls.length = 0;
  installApi();
});

describe("SettingsView inventory controls (M3.3)", () => {
  it("refresh without consent opens the consent gate, never scans", async () => {
    refreshQueue.push({ kind: "needs-consent" });
    render(<SettingsView />);
    fireEvent.click(screen.getByTestId("inventory-refresh"));
    expect(await screen.findByTestId("consent-gate")).toBeTruthy();
    expect(calls).toHaveLength(0);
    fireEvent.click(screen.getByTestId("consent-decline"));
    expect(screen.queryByTestId("consent-gate")).toBeNull();
  });

  it("accepting consent grants it and immediately retries the refresh", async () => {
    refreshQueue.push({ kind: "needs-consent" }, { kind: "imported", items: 42, path: "memory-scan", at: "2026-12-03T00:00:00Z" });
    render(<SettingsView />);
    fireEvent.click(screen.getByTestId("inventory-refresh"));
    fireEvent.click(await screen.findByTestId("consent-accept"));
    await waitFor(() =>
      expect(calls).toContain('set:{"scanConsent":true}'),
    );
    expect((await screen.findByTestId("inventory-status")).textContent).toContain("42 items");
  });

  it("refresh result (error) is shown in the status line", async () => {
    refreshQueue.push({ kind: "error", message: "Warframe is not running" });
    render(<SettingsView />);
    fireEvent.click(screen.getByTestId("inventory-refresh"));
    await waitFor(() =>
      expect(screen.getByTestId("inventory-status").textContent).toContain("Warframe is not running"),
    );
  });

  it("interval picker persists the choice; revoke drops consent", async () => {
    settings = { scanConsent: true, refreshMinutes: 10 }; // settings mock is read live
    render(<SettingsView />);
    await waitFor(() =>
      expect(screen.getByTestId("consent-state").textContent).toContain("granted"),
    );
    fireEvent.click(screen.getByTestId("refresh-30"));
    await waitFor(() => expect(calls).toContain('set:{"refreshMinutes":30}'));
    fireEvent.click(screen.getByTestId("consent-revoke"));
    await waitFor(() => expect(calls).toContain('set:{"scanConsent":false}'));
  });
});
