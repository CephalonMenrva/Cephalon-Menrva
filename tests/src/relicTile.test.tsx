/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import RelicTile from "../../src/app/RelicTile";
import type { RelicEntry } from "../../shared/api";

afterEach(cleanup);

const helps = [
  { itemName: "Ash Prime Neuroptics", key: "a", rarity: null, chance: null, chances: {} },
  { itemName: "Ash Prime Chassis", key: "b", rarity: null, chance: null, chances: {} },
  { itemName: "Ash Prime Systems", key: "c", rarity: null, chance: null, chances: {} },
  { itemName: "Braton Prime Stock", key: "d", rarity: null, chance: null, chances: {} },
];

const entry = (over: Partial<RelicEntry>): RelicEntry => ({
  id: "Axi A1",
  tier: "Axi",
  table: "A1",
  own: {
    states: { Exceptional: 1, Intact: 3, Flawless: 0, Radiant: 0 },
    total: 4,
    anyOwned: true,
  },
  icon: "/art/E.png",
  helps,
  pinnedRelated: false,
  rewards: helps.map((r) => ({ ...r, owned: false })),
  chanceSums: {},
  ...over,
});

describe("RelicTile (relic-grid stage)", () => {
  it("owned relic: relic art, counts, needed badge and clamped helps", () => {
    render(<RelicTile entry={entry({})} selected={false} onSelect={() => undefined} />);
    const card = screen.getByTestId("relic-Axi A1");
    expect(card.getAttribute("data-tier")).toBe("Axi");
    expect(screen.getByTestId("relic-tile-Axi A1").querySelector("img")?.getAttribute("src")).toBe(
      "wfc-icon://static/art/E.png",
    );
    expect(card.textContent).toContain("Axi");
    expect(screen.getByTestId("relic-own-Axi A1").textContent).toBe("E1 · I3");
    expect(screen.getByTestId("relic-needed-Axi A1").textContent).toBe("4");
    expect(screen.getByTestId("relic-helps-Axi A1").textContent).toContain("Ash Prime Systems");
    expect(screen.getByTestId("relic-helps-Axi A1").textContent).toContain("+1 more");
    expect(card.textContent).not.toContain("Braton Prime Stock");
  });

  it("no art: table id in the tier color is the fallback", () => {
    render(<RelicTile entry={entry({ icon: null })} selected={false} onSelect={() => undefined} />);
    const art = screen.getByTestId("relic-tile-Axi A1");
    expect(art.querySelector("img")).toBeNull();
    expect(art.textContent).toBe("A1");
  });

  it("a failed icon fetch swaps in the text fallback", () => {
    render(<RelicTile entry={entry({})} selected={false} onSelect={() => undefined} />);
    const art = screen.getByTestId("relic-tile-Axi A1");
    fireEvent.error(art.querySelector("img")!);
    expect(art.querySelector("img")).toBeNull();
    expect(art.textContent).toBe("A1");
  });

  it("click selects; unknown tier falls back to muted styling", () => {
    let clicked = 0;
    render(
      <RelicTile
        entry={entry({ id: "Vetra Z9", tier: "Vetra", table: "Z9", icon: null })}
        selected
        onSelect={() => clicked++}
      />,
    );
    fireEvent.click(screen.getByTestId("relic-Vetra Z9"));
    expect(clicked).toBe(1);
    // Selected card keeps the accent border (no opacity-60 anywhere).
    expect(screen.getByTestId("relic-Vetra Z9").className).not.toContain("opacity-60");
    const art = screen.getByTestId("relic-tile-Vetra Z9");
    expect(art.textContent).toBe("Z9");
    expect(art.querySelector("span")?.className).toContain("text-muted");
  });

  it("unowned with nothing needed: dimmed, no badge, quiet footer", () => {
    render(
      <RelicTile
        entry={entry({
          own: { states: {}, total: 0, anyOwned: false },
          helps: [],
        })}
        selected={false}
        onSelect={() => undefined}
      />,
    );
    const card = screen.getByTestId("relic-Axi A1");
    expect(card.className).toContain("opacity-60");
    expect(screen.getByTestId("relic-own-Axi A1").textContent).toBe("not owned");
    expect(screen.queryByTestId("relic-needed-Axi A1")).toBeNull();
    expect(card.textContent).toContain("nothing still needed");
  });
});
