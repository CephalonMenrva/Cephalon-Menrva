/** @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ItemCard, { cardCornerText, stageRingClass } from "../../src/app/ItemCard";
import type { ChecklistEntry } from "../../shared/api";
import { ENTRIES } from "./completionFixtures";
import { afterEach } from "vitest";

afterEach(cleanup);

const byName = (name: string): ChecklistEntry => {
  const e = ENTRIES.find((x) => x.name === name);
  if (!e) throw new Error(`fixture ${name} missing`);
  return e;
};

const noop = (): void => undefined;

/** The mastered DE icon is a second <img> on the card, so icon queries scope
 *  to the wfc-icon:// art only. */
const iconImg = (sel: string): HTMLImageElement | null =>
  screen.getByTestId(sel).querySelector('img[src^="wfc-icon:"]');

describe("cardCornerText", () => {
  it("multi-part partial shows parts owned; built shows level; mastered/missing show nothing", () => {
    expect(cardCornerText(byName("Ash Prime"))).toBe("1/3");
    expect(cardCornerText(byName("Skana"))).toBe("7");
    expect(cardCornerText(byName("Ash"))).toBeNull();
    expect(cardCornerText(byName("Mag"))).toBeNull();
  });
});

describe("stageRingClass (status rings setting)", () => {
  it("green mastered, yellow partial+built, red missing", () => {
    expect(stageRingClass("mastered")).toBe("ring-2 ring-success");
    expect(stageRingClass("partial")).toBe("ring-2 ring-warning");
    expect(stageRingClass("built")).toBe("ring-2 ring-warning");
    expect(stageRingClass("missing")).toBe("ring-2 ring-danger");
  });

  it("color-blind palette: blue replaces green, orange replaces red, yellow stays", () => {
    expect(stageRingClass("mastered", true)).toBe("ring-2 ring-info");
    expect(stageRingClass("partial", true)).toBe("ring-2 ring-warning");
    expect(stageRingClass("built", true)).toBe("ring-2 ring-warning");
    expect(stageRingClass("missing", true)).toBe("ring-2 ring-orange");
  });
});

describe("ItemCard", () => {
  it("renders icon via wfc-icon scheme with row-compatible test IDs", () => {
    render(
      <ItemCard
        entry={byName("Ash")}
        testPrefix="warframes"
        selected={false}
        onSelect={noop}
        onPin={noop}
      />,
    );
    // The mastered DE icon is a second <img>, so scope to the wfc-icon art.
    const img = iconImg("select-/wf/ash");
    expect(img?.getAttribute("src")).toBe("wfc-icon://static/Ash.png");
    expect(screen.getByTestId("warframes-/wf/ash")).toBeTruthy();
    expect(screen.getByTestId("pin-/wf/ash")).toBeTruthy();
  });

  it("failed icon load falls back to the letter tile", () => {
    render(
      <ItemCard
        entry={byName("Ash")}
        testPrefix="warframes"
        selected={false}
        onSelect={noop}
        onPin={noop}
      />,
    );
    const img = iconImg("select-/wf/ash");
    expect(img).toBeTruthy();
    fireEvent.error(img as Element);
    expect(iconImg("select-/wf/ash")).toBeNull();
    expect(screen.getByTestId("tile-/wf/ash").textContent).toBe("A");
  });

  it("null-icon entries render the letter tile straight away", () => {
    const noIcon = { ...byName("Skana"), icon: null };
    render(
      <ItemCard
        entry={noIcon}
        testPrefix="weapons"
        selected={false}
        onSelect={noop}
        onPin={noop}
      />,
    );
    expect(screen.getByTestId("select-/w/skana").querySelector("img")).toBeNull();
    expect(screen.getByTestId("select-/w/skana").textContent).toContain("S");
  });

  it("corner stat shows parts for partial and level for built", () => {
    const { unmount } = render(
      <ItemCard
        entry={byName("Ash Prime")}
        testPrefix="warframes"
        selected={false}
        onSelect={noop}
        onPin={noop}
      />,
    );
    expect(screen.getByTestId("corner-/wf/ashprime").textContent).toBe("1/3");
    unmount();
    render(
      <ItemCard
        entry={byName("Skana")}
        testPrefix="weapons"
        selected={false}
        onSelect={noop}
        onPin={noop}
      />,
    );
    expect(screen.getByTestId("corner-/w/skana").textContent).toBe("7");
  });

  it("rank bar: full success for mastered, proportional accent otherwise", () => {
    const { rerender } = render(
      <ItemCard
        entry={byName("Ash")}
        testPrefix="warframes"
        selected={false}
        onSelect={noop}
        onPin={noop}
      />,
    );
    let bar = screen.getByTestId("rank-/wf/ash").firstElementChild as HTMLElement;
    expect(bar.style.width).toBe("100%");
    expect(bar.className).toContain("bg-success");
    rerender(
      <ItemCard
        entry={byName("Skana")}
        testPrefix="weapons"
        selected={false}
        onSelect={noop}
        onPin={noop}
      />,
    );
    bar = screen.getByTestId("rank-/w/skana").firstElementChild as HTMLElement;
    expect(parseFloat(bar.style.width)).toBeCloseTo((7 / 30) * 100);
    expect(bar.className).toContain("bg-accent");
  });

  it("select + pin callbacks fire; pinned state is reflected", () => {
    const onSelect = vi.fn();
    const onPin = vi.fn();
    render(
      <ItemCard
        entry={byName("Ash Prime")}
        testPrefix="warframes"
        selected
        onSelect={onSelect}
        onPin={onPin}
      />,
    );
    fireEvent.click(screen.getByTestId("select-/wf/ashprime"));
    fireEvent.click(screen.getByTestId("pin-/wf/ashprime"));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onPin).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("pin-/wf/ashprime").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("pin-/wf/ashprime").textContent).toBe("★");
    expect(screen.getByTestId("warframes-/wf/ashprime").className).toContain("border-accent");
  });

  it("showRings draws the stage ring around the card", () => {
    render(
      <ItemCard
        entry={byName("Ash")}
        testPrefix="warframes"
        selected={false}
        showRings
        onSelect={noop}
        onPin={noop}
      />,
    );
    expect(screen.getByTestId("warframes-/wf/ash").className).toContain("ring-2 ring-success");
    render(
      <ItemCard
        entry={byName("Mag")}
        testPrefix="warframes"
        selected={false}
        showRings
        onSelect={noop}
        onPin={noop}
      />,
    );
    expect(screen.getByTestId("warframes-/wf/mag").className).toContain("ring-2 ring-danger");
  });

  it("colorBlind swaps green/red for blue/orange", () => {
    render(
      <ItemCard
        entry={byName("Ash")}
        testPrefix="warframes"
        selected={false}
        showRings
        colorBlind
        onSelect={noop}
        onPin={noop}
      />,
    );
    expect(screen.getByTestId("warframes-/wf/ash").className).toContain("ring-2 ring-info");
  });

  it("no ring when showRings is off (default)", () => {
    render(
      <ItemCard
        entry={byName("Ash")}
        testPrefix="warframes"
        selected={false}
        onSelect={noop}
        onPin={noop}
      />,
    );
    expect(screen.getByTestId("warframes-/wf/ash").className).not.toContain("ring-");
  });

  it("mastered cards show the DE completed icon; others do not", () => {
    render(
      <ItemCard
        entry={byName("Ash")}
        testPrefix="warframes"
        selected={false}
        onSelect={noop}
        onPin={noop}
      />,
    );
    expect(screen.getByTestId("mastered-/wf/ash").getAttribute("alt")).toBe("Mastered");
    render(
      <ItemCard
        entry={byName("Mag")}
        testPrefix="warframes"
        selected={false}
        onSelect={noop}
        onPin={noop}
      />,
    );
    expect(screen.queryByTestId("mastered-/wf/mag")).toBeNull();
  });

  it("M6.8: crafting warning shows while a consumer is unmastered", () => {
    render(
      <ItemCard
        entry={byName("Skana")}
        testPrefix="weapons"
        selected={false}
        consumers={[
          { uniqueName: "/w/akjagara", name: "Akjagara", stage: "missing" },
          { uniqueName: "/w/dualkamas", name: "Dual Kamas", stage: "mastered" },
          { uniqueName: "/w/prismaskana", name: "Prisma Skana", stage: "built" },
        ]}
        onSelect={noop}
        onPin={noop}
      />,
    );
    const badge = screen.getByTestId("crafting-warn-/w/skana");
    expect(badge.textContent).toBe("!");
    // only the unmastered consumers are named; two of them -> plural wording
    const title = badge.getAttribute("title") ?? "";
    expect(title).toContain("Akjagara");
    expect(title).toContain("Prisma Skana");
    expect(title).not.toContain("Dual Kamas");
    expect(title).toContain("they are");
    expect(badge.className).toContain("bg-warning");
  });

  it("M6.8: no warning when every consumer is mastered or unknown", () => {
    const { unmount } = render(
      <ItemCard
        entry={byName("Skana")}
        testPrefix="weapons"
        selected={false}
        consumers={[{ uniqueName: "/w/x", name: "X", stage: "mastered" }]}
        onSelect={noop}
        onPin={noop}
      />,
    );
    expect(screen.queryByTestId("crafting-warn-/w/skana")).toBeNull();
    unmount();
    render(
      <ItemCard
        entry={byName("Skana")}
        testPrefix="weapons"
        selected={false}
        onSelect={noop}
        onPin={noop}
      />,
    );
    expect(screen.queryByTestId("crafting-warn-/w/skana")).toBeNull();
  });
});
