/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Sidebar from "../../src/app/Sidebar";
import type { SidebarState } from "../../src/app/sidebarState";
import type { ViewName } from "../../shared/views";

afterEach(cleanup);

const baseState: SidebarState = {
  width: 300,
  collapsed: false,
  order: ["dashboard", "warframes", "weapons", "relics"],
};

function renderSidebar(
  state = baseState,
  current: ViewName = "dashboard",
  weaponCategory: string | null = null,
) {
  const onSelect = vi.fn();
  const onStateChange = vi.fn();
  render(
    <Sidebar
      current={current}
      weaponCategory={weaponCategory}
      onSelect={onSelect}
      state={state}
      onStateChange={onStateChange}
    />,
  );
  return { onSelect, onStateChange };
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

  it("selects a view on click", () => {
    const { onSelect } = renderSidebar();
    fireEvent.click(screen.getByTestId("nav-weapons"));
    expect(onSelect).toHaveBeenCalledWith("weapons");
  });

  it("shows the weapon category list when on the Weapons view", () => {
    renderSidebar(baseState, "weapons");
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
  });

  it("hides the weapon category list on other views and when collapsed", () => {
    renderSidebar(); // dashboard
    expect(screen.queryByTestId("weapon-categories")).toBeNull();

    cleanup();
    renderSidebar({ ...baseState, collapsed: true }, "weapons");
    expect(screen.queryByTestId("weapon-categories")).toBeNull();
  });

  it("category click drills into that category; toggle collapses the list", () => {
    const { onSelect } = renderSidebar(baseState, "weapons");
    fireEvent.click(screen.getByTestId("weapon-cat-primary"));
    expect(onSelect).toHaveBeenCalledWith("weapons", "primary");

    fireEvent.click(screen.getByTestId("weapon-categories-toggle"));
    expect(screen.queryByTestId("weapon-categories")).toBeNull();
    fireEvent.click(screen.getByTestId("weapon-categories-toggle"));
    expect(screen.getByTestId("weapon-categories")).toBeTruthy();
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
});
