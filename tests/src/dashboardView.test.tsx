/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import DashboardView from "../../src/views/DashboardView";
import { DEFAULT_SETTINGS } from "../../shared/api";
import { ENTRIES, installBridge, makeSummary } from "./completionFixtures";

afterEach(cleanup);

describe("Dashboard (M4.5)", () => {
  beforeEach(() => installBridge(ENTRIES));

  it("headline, category bars, pinned list and the next-easiest grid", async () => {
    render(<DashboardView />);
    expect((await screen.findByTestId("dashboard-percent")).textContent).toBe("20%");
    expect(screen.getByTestId("dashboard-bar-fill").style.width).toBe("20%");
    expect(screen.getByTestId("subbar-warframes-pct").textContent).toBe("1/3 · 33.3%");
    expect(screen.getByTestId("subbar-warframes-fill").style.width).toBe("33.3%");
    expect(screen.getByTestId("subbar-weapons-pct").textContent).toBe("0/2 · 0%");
    expect(screen.getByTestId("subbar-weapons-fill").style.width).toBe("0%");
    expect(screen.getByTestId("dashboard-counts").textContent).toContain("1 mastered");
    expect(screen.getByTestId("dashboard-counts").textContent).toContain("of 5");
    expect(screen.getByTestId("category-warframe").textContent).toContain("33.3%");
    expect(screen.getByTestId("category-primary").textContent).toContain("0/2");
    // "Next easiest targets" ships as the grid (featuresToAdd.md dashboard
    // half): unmastered targets with their still-needed parts beside the art.
    expect(screen.getByTestId("next-easiest-grid")).toBeTruthy();
    expect(screen.getByTestId("target-/wf/ashprime")).toBeTruthy();
    expect(screen.queryByTestId("target-/wf/ash")).toBeNull(); // mastered -> never ranked
    expect(screen.getByTestId("pinned-/wf/ashprime").textContent).toContain("Ash Prime");
  });

  it("prime counts on the headline and category rows (P2)", async () => {
    render(<DashboardView />);
    expect((await screen.findByTestId("dashboard-prime")).textContent).toContain("0/1 mastered");
    // featuresToAdd.md #8: the rollup carries a bar like the sub-bars
    // (0/1 mastered -> 0%).
    expect(screen.getByTestId("dashboard-prime-fill").style.width).toBe("0%");
    expect(screen.getByTestId("category-prime-warframe").textContent).toContain("prime 0/1");
    // Categories without any prime rows get no prime annotation.
    expect(screen.queryByTestId("category-prime-primary")).toBeNull();
  });

  it("category cards drill into the matching view (P3)", async () => {
    const onDrill = vi.fn();
    render(<DashboardView onDrill={onDrill} />);
    await screen.findByTestId("dashboard-percent");
    fireEvent.click(screen.getByTestId("category-card-warframe"));
    expect(onDrill).toHaveBeenLastCalledWith("warframes", null);
    fireEvent.click(screen.getByTestId("category-card-primary"));
    expect(onDrill).toHaveBeenLastCalledWith("weapons", "primary");
  });

  it("pinned items group by warframes/weapons as full cards", async () => {
    installBridge(ENTRIES.map((e) => ({ ...e, pinned: true })));
    render(<DashboardView />);
    const warframeGroup = await screen.findByTestId("pinned-group-warframes");
    expect(screen.getByTestId("pinned-group-weapons")).toBeTruthy();
    expect(screen.queryByTestId("pinned-group-other")).toBeNull();
    expect(warframeGroup.textContent).toContain("Ash Prime");
    expect(warframeGroup.textContent).toContain("Mag");
    // Cards carry the same signals as the checklist grids: DE completion
    // art for mastered, parts/level corner stats, and an unpin star.
    expect(screen.getByTestId("mastered-/wf/ash")).toBeTruthy();
    expect(screen.getByTestId("corner-/wf/ashprime").textContent).toBe("1/3");
    expect(screen.getByTestId("corner-/w/skana").textContent).toBe("7");
    expect(screen.queryByTestId("corner-/wf/mag")).toBeNull();
    expect(screen.getByTestId("pin-/wf/ash")).toBeTruthy();
  });

  it("clicking a pinned card opens the detail popup", async () => {
    installBridge(ENTRIES.map((e) => ({ ...e, pinned: true })));
    render(<DashboardView />);
    fireEvent.click(await screen.findByTestId("select-/wf/ash"));
    expect(screen.getByTestId("item-detail-/wf/ash")).toBeTruthy();
    fireEvent.click(screen.getByTestId("detail-close-/wf/ash"));
    await waitFor(() => expect(screen.queryByTestId("item-detail-/wf/ash")).toBeNull());
  });

  it("a next-easiest row opens the shared detail popup", async () => {
    render(<DashboardView />);
    fireEvent.click(await screen.findByTestId("target-open-/wf/ashprime"));
    expect(screen.getByTestId("item-detail-/wf/ashprime")).toBeTruthy();
  });

  it("no inventory loaded -> import prompt, no headline, no completion sections", async () => {
    const bridge = installBridge(ENTRIES);
    bridge.api.getCompletionSummary = async () => makeSummary(ENTRIES, false);
    render(<DashboardView />);
    expect(await screen.findByTestId("dashboard-empty")).toBeTruthy();
    expect(screen.queryByTestId("dashboard-percent")).toBeNull();
    expect(screen.queryByTestId("category-warframe")).toBeNull();
    expect(screen.queryByTestId("next-easiest-grid")).toBeNull();
  });

  // Regression (bug report 2026-12-04): a pin is a user override joined onto
  // item-DB entries, so it must show on the dashboard even before the first
  // inventory import — the section used to be trapped behind hasInventory.
  it("no inventory + pinned entries -> pinned cards render, unpin works", async () => {
    const bridge = installBridge(ENTRIES);
    bridge.api.getCompletionSummary = async () => makeSummary(ENTRIES, false);
    render(<DashboardView />);
    const group = await screen.findByTestId("pinned-group-warframes");
    expect(screen.getByTestId("dashboard-empty")).toBeTruthy(); // warning stays
    expect(group.textContent).toContain("Ash Prime");
    expect(screen.getByTestId("pinnedcard-/wf/ashprime")).toBeTruthy();
    // The pin star still unpins from the dashboard without an inventory.
    fireEvent.click(screen.getByTestId("pin-/wf/ashprime"));
    await waitFor(() => expect(screen.queryByTestId("pinned-group-warframes")).toBeNull());
    expect(screen.getByTestId("dashboard-empty")).toBeTruthy();
  });

  // A fully-mastered account keeps the section but sees the mastered note —
  // the grid itself only renders when something is still unmastered.
  it("everything mastered -> next-easiest shows the mastered note", async () => {
    const mastered = ENTRIES.map((e) => ({
      ...e,
      stage: "mastered" as const,
      level: 30,
      pinned: false,
    }));
    installBridge(mastered);
    render(<DashboardView />);
    await screen.findByTestId("dashboard-percent");
    expect(screen.getByText("Everything is mastered.")).toBeTruthy();
    expect(screen.queryByTestId("next-easiest-grid")).toBeNull();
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
