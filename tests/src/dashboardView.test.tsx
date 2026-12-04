/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import DashboardView from "../../src/views/DashboardView";
import { DEFAULT_SETTINGS } from "../../shared/api";
import { ENTRIES, installBridge } from "./completionFixtures";

afterEach(cleanup);

describe("Dashboard (M4.5)", () => {
  beforeEach(() => installBridge(ENTRIES));

  it("headline, category bars, easiest list and pinned list", async () => {
    render(<DashboardView />);
    expect((await screen.findByTestId("dashboard-percent")).textContent).toBe("20%");
    expect(screen.getByTestId("dashboard-counts").textContent).toContain("1 mastered");
    expect(screen.getByTestId("dashboard-counts").textContent).toContain("of 5");
    expect(screen.getByTestId("category-warframe").textContent).toContain("33.3%");
    expect(screen.getByTestId("category-primary").textContent).toContain("0/2");
    expect(screen.getByTestId("easiest-/wf/ashprime").textContent).toContain("2 parts missing");
    expect(screen.getByTestId("easiest-/wf/ashprime").textContent).toContain("25,000");
    expect(screen.getByTestId("pinned-/wf/ashprime").textContent).toContain("Ash Prime");
  });

  it("no inventory loaded -> import prompt, no headline", async () => {
    const bridge = installBridge(ENTRIES);
    bridge.api.getCompletionSummary = async () => ({ ...bridge.summary, hasInventory: false });
    render(<DashboardView />);
    expect(await screen.findByTestId("dashboard-empty")).toBeTruthy();
    expect(screen.queryByTestId("dashboard-percent")).toBeNull();
  });

  it("everything mastered -> empty easiest list note", async () => {
    const mastered = ENTRIES.map((e) => ({
      ...e,
      stage: "mastered" as const,
      level: 30,
      pinned: false,
    }));
    installBridge(mastered);
    render(<DashboardView />);
    expect(await screen.findByText("Everything is mastered.")).toBeTruthy();
    expect(screen.getByText(/Nothing pinned/)).toBeTruthy();
  });

  it("no bridge -> loading/none note", async () => {
    Object.defineProperty(window, "api", { value: undefined, configurable: true });
    render(<DashboardView />);
    expect(await screen.findByText("No completion data — bridge unavailable.")).toBeTruthy();
  });

  it("icon prompt: download marks asked and prefetches", async () => {
    const bridge = installBridge(ENTRIES);
    render(<DashboardView />);
    await screen.findByTestId("icon-prompt");
    fireEvent.click(screen.getByTestId("icon-prompt-download"));
    await waitFor(() => expect(screen.queryByTestId("icon-prompt")).toBeNull());
    expect(bridge.settings.iconPrefetchAsked).toBe(true);
    expect(bridge.calls).toContain("icons-prefetch");
  });

  it("icon prompt: Later dismisses without prefetch", async () => {
    const bridge = installBridge(ENTRIES);
    render(<DashboardView />);
    await screen.findByTestId("icon-prompt");
    fireEvent.click(screen.getByTestId("icon-prompt-later"));
    await waitFor(() => expect(screen.queryByTestId("icon-prompt")).toBeNull());
    expect(bridge.settings.iconPrefetchAsked).toBe(true);
    expect(bridge.calls).not.toContain("icons-prefetch");
  });

  it("icon prompt hidden once answered", async () => {
    const bridge = installBridge(ENTRIES);
    bridge.settings = { ...DEFAULT_SETTINGS, iconPrefetchAsked: true };
    render(<DashboardView />);
    await screen.findByTestId("dashboard-percent");
    expect(screen.queryByTestId("icon-prompt")).toBeNull();
  });
});
