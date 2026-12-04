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

  it("selecting a row opens detail with parts + farm rows for each missing part", async () => {
    render(<WarframesView />);
    fireEvent.click(await screen.findByTestId("select-/wf/ashprime"));
    const detail = await screen.findByTestId("item-detail-/wf/ashprime");
    expect(detail.textContent).toContain("Ash Prime");
    expect(screen.getByTestId("part-/p/ap-n").textContent).toBe("✘");
    expect(screen.getByTestId("part-/p/ap-c").textContent).toBe("✔");
    const neuro = screen.getByTestId("farm-Ash Prime Neuroptics");
    expect(neuro.textContent).toContain("Lith A3 Relic");
    expect(neuro.textContent).toContain("25.66%");
    const systems = screen.getByTestId("farm-Ash Prime Systems");
    expect(systems.textContent).toContain("rot C");
    fireEvent.click(screen.getByTestId("detail-close-/wf/ashprime"));
    expect(screen.queryByTestId("item-detail-/wf/ashprime")).toBeNull();
  });

  it("mastered item detail shows no farm sections", async () => {
    render(<WarframesView />);
    fireEvent.click(await screen.findByTestId("select-/wf/ash"));
    await screen.findByTestId("item-detail-/wf/ash");
    expect(screen.queryByTestId(/^farm-/)).toBeNull();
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
    const notes = await screen.findAllByText(/usually bought or traded/);
    expect(notes).toHaveLength(3); // item + its 2 missing parts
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
});
