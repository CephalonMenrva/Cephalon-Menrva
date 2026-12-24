/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import Sidebar from "../../src/app/Sidebar";
import type { SidebarState } from "../../src/app/sidebarState";
import type { ViewName } from "../../shared/views";
import { clearBridge, installBridge } from "./completionFixtures";

afterEach(cleanup);

const baseState: SidebarState = {
  width: 300,
  collapsed: false,
  order: ["dashboard", "warframes", "weapons", "relics"],
  weaponsOpen: true,
};

function renderSidebar(
  state = baseState,
  current: ViewName = "dashboard",
  weaponCategory: string | null = null,
) {
  const onSelect = vi.fn();
  const onStateChange = vi.fn();
  const onAbout = vi.fn();
  render(
    <Sidebar
      current={current}
      weaponCategory={weaponCategory}
      onSelect={onSelect}
      state={state}
      onStateChange={onStateChange}
      onAbout={onAbout}
    />,
  );
  return { onSelect, onStateChange, onAbout };
}

describe("Sidebar", () => {
  it("renders nav buttons in the stored order, then the settings cog", () => {
    renderSidebar();
    const buttons = screen.getAllByRole("button", {
      name: /Dashboard|Warframes|Weapons|Relics|Settings/,
    });
    expect(buttons.map((b) => b.getAttribute("data-testid"))).toEqual([
      "nav-dashboard",
      "nav-warframes",
      "nav-weapons",
      "nav-relics",
      "nav-settings", // fixed cog at the bottom, outside the reorderable list
    ]);
  });

  it("settings cog selects the settings view", () => {
    const { onSelect } = renderSidebar();
    fireEvent.click(screen.getByTestId("nav-settings"));
    expect(onSelect).toHaveBeenCalledWith("settings");
  });

  it("the about icon beside the cog reports an about click", () => {
    const { onAbout, onSelect } = renderSidebar();
    // Labelled "About" next to the icon (post-0.3.0 request) - same pattern
    // as the settings cog label.
    expect(screen.getByTestId("nav-about").textContent).toContain("About");
    fireEvent.click(screen.getByTestId("nav-about"));
    expect(onAbout).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled(); // About is a dialog, not a view
    // Still reachable (icon-only, no label) while the sidebar is collapsed.
    cleanup();
    const collapsed = renderSidebar({ ...baseState, collapsed: true });
    expect(screen.getByTestId("nav-about").textContent).not.toContain("About");
    fireEvent.click(screen.getByTestId("nav-about"));
    expect(collapsed.onAbout).toHaveBeenCalledTimes(1);
  });

  it("selects a view on click", () => {
    const { onSelect } = renderSidebar();
    fireEvent.click(screen.getByTestId("nav-weapons"));
    expect(onSelect).toHaveBeenCalledWith("weapons");
  });

  it("weapon categories default open on any view and hide when collapsed", () => {
    // Default-open is persisted in SidebarState: the list is visible under
    // the Weapons entry without navigating there first.
    renderSidebar(); // dashboard
    const categories = screen.getByTestId("weapon-categories");
    expect(Array.from(categories.querySelectorAll("button")).map((b) => b.textContent)).toEqual([
      "Primary",
      "Secondary",
      "Melee",
      "Archwing",
      "Companion",
      "Modular",
      "RailJack",
    ]);

    cleanup();
    renderSidebar({ ...baseState, collapsed: true }, "weapons");
    expect(screen.queryByTestId("weapon-categories")).toBeNull();
  });

  it("category click drills into that category; toggle reports the collapsed state", () => {
    const { onSelect, onStateChange } = renderSidebar(baseState, "weapons");
    fireEvent.click(screen.getByTestId("weapon-cat-primary"));
    expect(onSelect).toHaveBeenCalledWith("weapons", "primary");

    // The toggle lives in the persisted sidebar state (survives restart).
    fireEvent.click(screen.getByTestId("weapon-categories-toggle"));
    expect(onStateChange).toHaveBeenLastCalledWith({ ...baseState, weaponsOpen: false });
  });

  it("active category is highlighted", () => {
    renderSidebar(baseState, "weapons", "melee");
    const active = screen.getByTestId("weapon-cat-melee");
    expect(active.className).toContain("text-accent");
    expect(screen.getByTestId("weapon-cat-primary").className).not.toContain("text-accent");
  });

  it("collapses and expands, hiding labels when collapsed", () => {
    const { onStateChange } = renderSidebar();
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(onStateChange).toHaveBeenLastCalledWith({ ...baseState, collapsed: true });

    cleanup();
    renderSidebar({ ...baseState, collapsed: true });
    expect(screen.queryByText("Warframes")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
  });

  it("reorders views with the up/down controls", () => {
    const { onStateChange } = renderSidebar();
    fireEvent.click(screen.getByRole("button", { name: "Move dashboard down" }));
    expect(onStateChange).toHaveBeenCalledWith({
      ...baseState,
      order: ["warframes", "dashboard", "weapons", "relics"],
    });
  });

  it("ignores moves that would leave the list", () => {
    const { onStateChange } = renderSidebar();
    fireEvent.click(screen.getByRole("button", { name: "Move dashboard up" }));
    fireEvent.click(screen.getByRole("button", { name: "Move relics down" }));
    expect(onStateChange).not.toHaveBeenCalled();
  });

  it("drag-resizes the width and clamps to the band", () => {
    const { onStateChange } = renderSidebar();
    const handle = screen.getByTestId("sidebar-resize-handle");
    fireEvent.mouseDown(handle);
    fireEvent.mouseMove(window, { clientX: 350 });
    expect(onStateChange).toHaveBeenLastCalledWith({ ...baseState, width: 350 });
    fireEvent.mouseMove(window, { clientX: 9999 });
    expect(onStateChange).toHaveBeenLastCalledWith({ ...baseState, width: 420 });
    fireEvent.mouseUp(window);
    fireEvent.mouseMove(window, { clientX: 200 });
    expect(onStateChange).toHaveBeenCalledTimes(2); // detached after mouseup
  });

  describe("update arrow beside the settings cog", () => {
    // The arrow only exists while the updater has something to say: hover
    // names the version, the click walks the Settings-card flow (download,
    // then restart once downloaded).
    it("stays hidden with no bridge and while the updater is idle", async () => {
      clearBridge();
      renderSidebar();
      expect(screen.queryByTestId("nav-update")).toBeNull();

      cleanup();
      installBridge([]); // bridge present, status idle
      renderSidebar();
      await act(async () => {}); // let the mount-time getUpdateStatus settle
      expect(screen.queryByTestId("nav-update")).toBeNull();
    });

    it("names the new version on hover and downloads on click", async () => {
      const bridge = installBridge([]);
      renderSidebar();
      await act(async () => {}); // mount fetch settles (idle)
      act(() => {
        bridge.pushUpdate({ kind: "available", version: "0.8.0", releaseNotes: null });
      });
      const arrow = screen.getByTestId("nav-update");
      expect(arrow.getAttribute("title")).toBe("New update available: 0.8.0");
      expect(arrow.getAttribute("aria-label")).toBe("New update available: 0.8.0");
      fireEvent.click(arrow);
      await waitFor(() => expect(bridge.calls).toContain("update-download"));
    });

    it("waits out the download with the percent, then restarts on click", async () => {
      const bridge = installBridge([]);
      renderSidebar();
      await act(async () => {});
      act(() => {
        bridge.pushUpdate({ kind: "downloading", version: "0.8.0", percent: 41.6 });
      });
      const busy = screen.getByTestId("nav-update");
      expect(busy.getAttribute("title")).toBe("Downloading update… 42%");
      expect((busy as HTMLButtonElement).disabled).toBe(true);

      act(() => {
        bridge.pushUpdate({ kind: "downloaded", version: "0.8.0" });
      });
      const ready = screen.getByTestId("nav-update");
      expect(ready.getAttribute("title")).toBe("Update 0.8.0 ready — click to restart and install");
      expect((ready as HTMLButtonElement).disabled).toBe(false);
      fireEvent.click(ready);
      await waitFor(() => expect(bridge.calls).toContain("update-install"));
    });
  });
});
