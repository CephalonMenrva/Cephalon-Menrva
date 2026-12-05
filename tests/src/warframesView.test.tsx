/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ItemDetail from "../../src/app/ItemDetail";
import type { DropRow } from "../../shared/api";
import WarframesView from "../../src/views/WarframesView";
import { DROPS, ENTRIES, clearBridge, installBridge } from "./completionFixtures";

afterEach(cleanup);

beforeEach(() => installBridge(ENTRIES));

describe("Warframes view (M4.2)", () => {
  it("renders warframe cards with badges and part progress, no weapons", async () => {
    render(<WarframesView />);
    expect(await screen.findByTestId("warframes-/wf/ashprime")).toBeTruthy();
    expect(screen.getByTestId("warframes-grid")).toBeTruthy();
    expect(screen.getByTestId("warframes-/wf/ash")).toBeTruthy();
    expect(screen.queryByTestId("warframes-/w/skana")).toBeNull();
    expect(screen.getByTestId("warframes-percent").textContent).toContain("1/5 mastered");
    expect(screen.getByTestId("warframes-count-mastered").textContent).toBe("1");
    expect(screen.getByTestId("warframes-/wf/ashprime").textContent).toContain("1/3 parts");
    expect(screen.getByTestId("warframes-/wf/ash").textContent).toContain("Mastered");
  });

  it("search narrows rows; stage filter combines with it", async () => {
    render(<WarframesView />);
    await screen.findByTestId("warframes-/wf/mag");
    fireEvent.change(screen.getByTestId("warframes-search"), { target: { value: "prime" } });
    expect(screen.getByTestId("warframes-/wf/ashprime")).toBeTruthy();
    expect(screen.queryByTestId("warframes-/wf/mag")).toBeNull();
    fireEvent.click(screen.getByTestId("warframes-stage-mastered"));
    expect(screen.getByText("No matches.")).toBeTruthy();
  });

  it("selecting a card opens a modal with parts; ⓘ expands farm rows", async () => {
    render(<WarframesView />);
    fireEvent.click(await screen.findByTestId("select-/wf/ashprime"));
    const detail = await screen.findByTestId("item-detail-/wf/ashprime");
    expect(detail.textContent).toContain("Ash Prime");
    expect(screen.getByTestId("parts-progress-/wf/ashprime").textContent).toBe("1/3 parts");
    expect(screen.getByTestId("part-/p/ap-n").textContent).toBe("✘");
    expect(screen.getByTestId("part-/p/ap-c").textContent).toBe("✔");
    // Farm sections stay collapsed behind their ⓘ button until clicked.
    expect(screen.queryByTestId("farm-Ash Prime Neuroptics")).toBeNull();
    fireEvent.click(screen.getByTestId("farm-info-/p/ap-n"));
    const neuro = screen.getByTestId("farm-Ash Prime Neuroptics");
    expect(neuro.textContent).toContain("Lith A3 Relic");
    expect(neuro.textContent).toContain("25.66%");
    fireEvent.click(screen.getByTestId("farm-info-/p/ap-s"));
    const systems = screen.getByTestId("farm-Ash Prime Systems");
    expect(systems.textContent).toContain("rot C");
    // ⓘ again collapses the section.
    fireEvent.click(screen.getByTestId("farm-info-/p/ap-n"));
    expect(screen.queryByTestId("farm-Ash Prime Neuroptics")).toBeNull();
    fireEvent.click(screen.getByTestId("detail-close-/wf/ashprime"));
    expect(screen.queryByTestId("item-detail-/wf/ashprime")).toBeNull();
  });

  it("backdrop click closes the modal", async () => {
    render(<WarframesView />);
    fireEvent.click(await screen.findByTestId("select-/wf/ashprime"));
    await screen.findByTestId("item-detail-/wf/ashprime");
    fireEvent.click(screen.getByTestId("warframes-modal-backdrop"));
    expect(screen.queryByTestId("item-detail-/wf/ashprime")).toBeNull();
  });

  it("mastered item detail shows no farm sections", async () => {
    render(<WarframesView />);
    fireEvent.click(await screen.findByTestId("select-/wf/ash"));
    await screen.findByTestId("item-detail-/wf/ash");
    expect(screen.queryByTestId(/^farm-/)).toBeNull();
    // Nothing left to craft either — the foundry list hides on mastered rows.
    expect(screen.queryByTestId("craft-requires-/wf/ash")).toBeNull();
  });

  it("prime chips are toggles (no All button) and carry live counts (P2)", async () => {
    render(<WarframesView />);
    await screen.findByTestId("warframes-/wf/mag");
    expect(screen.getByTestId("warframes-prime-count-prime").textContent).toBe("1");
    expect(screen.getByTestId("warframes-prime-count-non-prime").textContent).toBe("2");
    expect(screen.queryByTestId("warframes-prime-all")).toBeNull();
    fireEvent.click(screen.getByTestId("warframes-prime-prime"));
    expect(screen.getByTestId("warframes-/wf/ashprime")).toBeTruthy();
    expect(screen.queryByTestId("warframes-/wf/ash")).toBeNull();
    expect(screen.queryByTestId("warframes-/wf/mag")).toBeNull();
    // clicking the other chip switches the filter
    fireEvent.click(screen.getByTestId("warframes-prime-non-prime"));
    expect(screen.getByTestId("warframes-/wf/ash")).toBeTruthy();
    expect(screen.queryByTestId("warframes-/wf/ashprime")).toBeNull();
    // clicking the active chip toggles it off -> everything is back
    fireEvent.click(screen.getByTestId("warframes-prime-non-prime"));
    expect(screen.getByTestId("warframes-/wf/ashprime")).toBeTruthy();
    expect(screen.getByTestId("warframes-prime-non-prime").getAttribute("aria-pressed")).toBe(
      "false",
    );
  });

  it("hide owned checkbox removes mastered/built rows", async () => {
    render(<WarframesView />);
    // Ash is mastered in the fixture; Ash Prime (partial) and Mag (missing) are not.
    expect(await screen.findByTestId("warframes-/wf/ash")).toBeTruthy();
    fireEvent.click(screen.getByTestId("warframes-hide-owned"));
    expect(screen.queryByTestId("warframes-/wf/ash")).toBeNull();
    expect(screen.getByTestId("warframes-/wf/ashprime")).toBeTruthy();
    expect(screen.getByTestId("warframes-/wf/mag")).toBeTruthy();
    fireEvent.click(screen.getByTestId("warframes-hide-owned"));
    expect(screen.getByTestId("warframes-/wf/ash")).toBeTruthy();
  });

  it("detail shows prime badge, part icon tiles and have/needed craft grid (P2)", async () => {
    render(<WarframesView />);
    fireEvent.click(await screen.findByTestId("select-/wf/ashprime"));
    const detail = await screen.findByTestId("item-detail-/wf/ashprime");
    expect(screen.getByTestId("prime-badge-/wf/ashprime")).toBeTruthy();
    // Parts grid: parts with a DB icon render as cached wfc-icon images;
    // iconless parts fall back to a letter tile.
    expect(screen.getByTestId("parts-grid-/wf/ashprime")).toBeTruthy();
    const img = detail.querySelector("img");
    expect(img?.getAttribute("src")).toBe(
      "wfc-icon://static/Lotus/x/GenericWarframePrimeChassis.png",
    );
    expect(screen.getByTestId("part-tile-/p/ap-n").textContent).toBe("A");
    // Foundry list: stocked ingredients are success-coloured, short ones warn.
    expect(screen.getByTestId("craft-count-/res/ferrite").textContent).toBe("1500/1000");
    expect(screen.getByTestId("craft-count-/res/ferrite").className).toContain("text-success");
    expect(screen.getByTestId("craft-count-/res/gallium").textContent).toBe("12/90");
    expect(screen.getByTestId("craft-count-/res/gallium").className).toContain("text-warning");
  });

  it("pin button re-fetches and shows the pinned star", async () => {
    const bridge = installBridge(ENTRIES);
    render(<WarframesView />);
    const mag = await screen.findByTestId("warframes-/wf/mag");
    expect(mag.textContent).not.toContain("★");
    fireEvent.click(screen.getByTestId("pin-/wf/mag"));
    await waitFor(() => expect(screen.getByTestId("warframes-/wf/mag").textContent).toContain("★"));
    expect(bridge.calls).toEqual(["pin:/wf/mag"]);
  });

  it("exclude from the detail removes the row", async () => {
    const bridge = installBridge(ENTRIES);
    render(<WarframesView />);
    fireEvent.click(await screen.findByTestId("select-/wf/mag"));
    await screen.findByTestId("item-detail-/wf/mag");
    fireEvent.click(screen.getByTestId("detail-exclude-/wf/mag"));
    await waitFor(() => expect(screen.queryByTestId("warframes-/wf/mag")).toBeNull());
    expect(bridge.calls).toEqual(["exclude:/wf/mag"]);
  });

  it("refetches when the inventory status changes", async () => {
    const bridge = installBridge(ENTRIES);
    render(<WarframesView />);
    await screen.findByTestId("warframes-/wf/mag");
    bridge.setEntries(ENTRIES.filter((e) => e.category !== "warframe" || e.name !== "Mag"));
    bridge.pushStatus();
    await waitFor(() => expect(screen.queryByTestId("warframes-/wf/mag")).toBeNull());
  });

  it("no bridge -> no rows, no crash", async () => {
    clearBridge();
    render(<WarframesView />);
    expect(await screen.findByText("No matches.")).toBeTruthy();
    expect(screen.queryByTestId("warframes-percent")).toBeNull();
  });

  it("detail without bridge falls back to the no-drop-data note", async () => {
    clearBridge();
    render(
      <ItemDetail
        entry={ENTRIES[1]}
        onClose={() => undefined}
        onPin={() => undefined}
        onExclude={() => undefined}
      />,
    );
    // Expand all three targets (whole item + 2 missing parts) via their ⓘ buttons.
    fireEvent.click(await screen.findByTestId("farm-info-item-/wf/ashprime"));
    fireEvent.click(screen.getByTestId("farm-info-/p/ap-n"));
    fireEvent.click(screen.getByTestId("farm-info-/p/ap-s"));
    const notes = await screen.findAllByText(/usually bought or traded/);
    expect(notes).toHaveLength(3);
  });

  it("drop rows fetched after the detail unmounts are discarded", async () => {
    const bridge = installBridge(ENTRIES);
    let resolveDrops: (rows: DropRow[]) => void = () => undefined;
    const pending = new Promise<DropRow[]>((r) => {
      resolveDrops = r;
    });
    bridge.api.getDropSources = () => pending;
    const view = render(
      <ItemDetail
        entry={ENTRIES[1]}
        onClose={() => undefined}
        onPin={() => undefined}
        onExclude={() => undefined}
      />,
    );
    view.unmount();
    resolveDrops(DROPS["Ash Prime Neuroptics"]);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(view.container.textContent).toBe("");
  });

  it("status rings color-code cards by stage (setting defaults on)", async () => {
    render(<WarframesView />);
    await screen.findByTestId("warframes-/wf/ash");
    expect(screen.getByTestId("warframes-/wf/ash").className).toContain("ring-success");
    expect(screen.getByTestId("warframes-/wf/ashprime").className).toContain("ring-warning");
    expect(screen.getByTestId("warframes-/wf/mag").className).toContain("ring-danger");
  });

  it("gridRings off in settings removes the rings", async () => {
    const bridge = installBridge(ENTRIES);
    bridge.settings = { ...bridge.settings, gridRings: false };
    render(<WarframesView />);
    await screen.findByTestId("warframes-/wf/ash");
    expect(screen.getByTestId("warframes-/wf/ash").className).not.toContain("ring-");
  });

  it("colorBlindRings swaps green/red for blue/orange", async () => {
    const bridge = installBridge(ENTRIES);
    bridge.settings = { ...bridge.settings, colorBlindRings: true };
    render(<WarframesView />);
    await screen.findByTestId("warframes-/wf/ash");
    expect(screen.getByTestId("warframes-/wf/ash").className).toContain("ring-info");
    expect(screen.getByTestId("warframes-/wf/mag").className).toContain("ring-orange");
  });
});
