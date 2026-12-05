/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PartsView from "../../src/views/PartsView";
import { ENTRIES, installBridge } from "./completionFixtures";

afterEach(cleanup);

// ENTRIES carries 9 distinct parts: 4 owned (Ash x3 + Ash Prime Chassis),
// 5 not owned (Ash Prime Neuroptics/Systems + Mag x3). Its craftRequires add
// 3 materials: Ferrite (Ash have 0 -> missing), Gallium and Rubedo (stocked).

describe("Parts view (P3)", () => {
  beforeEach(() => installBridge(ENTRIES));

  it("lists every distinct part and material with counts, sorted by name", async () => {
    render(<PartsView />);
    expect(await screen.findByTestId("parts-grid")).toBeTruthy();
    expect(screen.getByTestId("parts-summary").textContent).toBe(
      "9 blueprints · 3 materials · 6 not owned",
    );
    expect(screen.getByTestId("parts-count-all").textContent).toBe("12");
    expect(screen.getByTestId("parts-count-part").textContent).toBe("9");
    expect(screen.getByTestId("parts-count-material").textContent).toBe("3");
    expect(screen.getByTestId("parts-count-missing").textContent).toBe("6");
    const names = Array.from(screen.getByTestId("parts-grid").querySelectorAll("li")).map(
      (li) => li.textContent,
    );
    expect(names[0]).toContain("Ash Chassis"); // sorted by name
    expect(names[names.length - 1]).toContain("Rubedo");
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

  it("missing filter shows only unowned parts and materials", async () => {
    render(<PartsView />);
    await screen.findByTestId("parts-grid");
    fireEvent.click(screen.getByTestId("parts-filter-missing"));
    expect(screen.getByTestId("parts-filter-missing").getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByTestId("parts-/p/ash-c")).toBeNull(); // owned
    expect(screen.getByTestId("parts-/p/ap-n")).toBeTruthy();
    expect(screen.getByTestId("parts-/p/mag-s")).toBeTruthy();
    expect(screen.getAllByTestId(/^parts-\/p\//)).toHaveLength(5);
    // Ferrite (have 0) joins the unowned parts; stocked materials do not.
    expect(screen.getByTestId("parts-/res/ferrite")).toBeTruthy();
    expect(screen.queryByTestId("parts-/res/gallium")).toBeNull();
  });

  it("Parts and Materials filters split the grid by kind", async () => {
    render(<PartsView />);
    await screen.findByTestId("parts-grid");
    fireEvent.click(screen.getByTestId("parts-filter-material"));
    expect(screen.getByTestId("parts-filter-material").getAttribute("aria-checked")).toBe("true");
    expect(screen.getAllByTestId(/^parts-\/res\//)).toHaveLength(3); // Ferrite, Gallium, Rubedo
    expect(screen.queryByTestId("parts-/p/ash-c")).toBeNull();
    fireEvent.click(screen.getByTestId("parts-filter-part"));
    expect(screen.getAllByTestId(/^parts-\/p\//)).toHaveLength(9);
    expect(screen.queryByTestId("parts-/res/ferrite")).toBeNull();
  });

  it("search finds materials by name; the panel lists their consumers", async () => {
    render(<PartsView />);
    await screen.findByTestId("parts-grid");
    fireEvent.change(screen.getByTestId("parts-search"), { target: { value: "ferrite" } });
    fireEvent.click(screen.getByTestId("parts-/res/ferrite"));
    const panel = screen.getByTestId("needed-by-/res/ferrite");
    expect(panel.textContent).toContain("Ferrite");
    expect(panel.textContent).toContain("✘ not owned"); // Ash's Ferrite have 0
    expect(panel.textContent).toContain("Needed by 2 items"); // Ash + Ash Prime
    expect(screen.getByTestId("consumer-/wf/ash")).toBeTruthy();
    expect(screen.getByTestId("consumer-/wf/ashprime")).toBeTruthy();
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
