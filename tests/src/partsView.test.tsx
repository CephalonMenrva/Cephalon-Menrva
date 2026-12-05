/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PartsView from "../../src/views/PartsView";
import { ENTRIES, installBridge } from "./completionFixtures";

afterEach(cleanup);

// ENTRIES carries 9 distinct parts: 4 owned (Ash x3 + Ash Prime Chassis),
// 5 not owned (Ash Prime Neuroptics/Systems + Mag x3).

describe("Parts view (P3)", () => {
  beforeEach(() => installBridge(ENTRIES));

  it("lists every distinct part with counts, sorted by name", async () => {
    render(<PartsView />);
    expect(await screen.findByTestId("parts-grid")).toBeTruthy();
    expect(screen.getByTestId("parts-summary").textContent).toBe("9 blueprints · 5 not owned");
    expect(screen.getByTestId("parts-count-all").textContent).toBe("9");
    expect(screen.getByTestId("parts-count-missing").textContent).toBe("5");
    const names = Array.from(screen.getByTestId("parts-grid").querySelectorAll("li")).map(
      (li) => li.textContent,
    );
    expect(names[0]).toContain("Ash Chassis"); // sorted by part name
    expect(names[names.length - 1]).toContain("Mag Systems");
  });

  it("part tiles show real icon art or the letter fallback, plus ✔/✘", async () => {
    render(<PartsView />);
    await screen.findByTestId("parts-grid");
    // Ash Prime Chassis carries a DB icon -> cached wfc-icon image.
    const img = screen.getByTestId("parts-/p/ap-c").querySelector("img");
    expect(img?.getAttribute("src")).toBe(
      "wfc-icon://static/Lotus/x/GenericWarframePrimeChassis.png",
    );
    // Mag Chassis has no icon -> letter tile.
    expect(screen.getByTestId("parts-tile-/p/mag-c").textContent).toBe("M");
    // Owned vs missing marks.
    expect(screen.getByTestId("parts-/p/ash-c").textContent).toContain("✔");
    expect(screen.getByTestId("parts-/p/ap-n").textContent).toContain("✘");
  });

  it("search matches part names and consuming item names", async () => {
    render(<PartsView />);
    await screen.findByTestId("parts-grid");
    fireEvent.change(screen.getByTestId("parts-search"), { target: { value: "mag" } });
    // Only Mag's own parts (part-name hit); Ash parts are not consumers of Mag.
    expect(screen.getByTestId("parts-/p/mag-c")).toBeTruthy();
    expect(screen.queryByTestId("parts-/p/ash-c")).toBeNull();
    // Consumer-name search: "Ash" surfaces every Ash + Ash Prime part.
    fireEvent.change(screen.getByTestId("parts-search"), { target: { value: "ash" } });
    expect(screen.getAllByTestId(/^parts-\/p\//)).toHaveLength(6);
    // Gibberish -> empty state.
    fireEvent.change(screen.getByTestId("parts-search"), { target: { value: "zzz" } });
    expect(screen.getByText("No parts match.")).toBeTruthy();
    expect(screen.queryByTestId("parts-grid")).toBeNull();
  });

  it("missing filter shows only unowned parts", async () => {
    render(<PartsView />);
    await screen.findByTestId("parts-grid");
    fireEvent.click(screen.getByTestId("parts-filter-missing"));
    expect(screen.getByTestId("parts-filter-missing").getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByTestId("parts-/p/ash-c")).toBeNull(); // owned
    expect(screen.getByTestId("parts-/p/ap-n")).toBeTruthy();
    expect(screen.getByTestId("parts-/p/mag-s")).toBeTruthy();
    expect(screen.getAllByTestId(/^parts-\/p\//)).toHaveLength(5);
  });

  it("selecting a part lists its consumers and opens the item detail", async () => {
    render(<PartsView />);
    await screen.findByTestId("parts-grid");
    fireEvent.click(screen.getByTestId("parts-/p/ap-n"));
    const panel = await screen.findByTestId("needed-by-/p/ap-n");
    expect(panel.textContent).toContain("Ash Prime Neuroptics");
    expect(panel.textContent).toContain("✘ not owned");
    expect(panel.textContent).toContain("Needed by 1 item");
    const consumer = screen.getByTestId("consumer-/wf/ashprime");
    expect(consumer.textContent).toContain("Ash Prime");
    fireEvent.click(consumer);
    expect(await screen.findByTestId("item-detail-/wf/ashprime")).toBeTruthy();
    // Closing the detail returns to the parts grid with the panel intact.
    fireEvent.click(screen.getByTestId("detail-close-/wf/ashprime"));
    expect(screen.queryByTestId("parts-modal")).toBeNull();
    expect(screen.getByTestId("needed-by-/p/ap-n")).toBeTruthy();
  });

  it("clicking the selected tile again (or Close) clears the panel", async () => {
    render(<PartsView />);
    await screen.findByTestId("parts-grid");
    const tile = screen.getByTestId("parts-/p/ash-c");
    fireEvent.click(tile);
    expect(screen.getByTestId("needed-by-/p/ash-c").textContent).toContain("✔ owned");
    expect(tile.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByTestId("needed-by-close"));
    expect(screen.queryByTestId("needed-by-/p/ash-c")).toBeNull();
    // Toggle-off via the tile itself.
    fireEvent.click(tile);
    fireEvent.click(tile);
    expect(screen.queryByTestId("needed-by-/p/ash-c")).toBeNull();
  });
});
