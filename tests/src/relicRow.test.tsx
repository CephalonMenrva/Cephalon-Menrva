/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import RelicRow from "../../src/app/RelicRow";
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
    states: { Exceptional: 0, Intact: 2, Flawless: 1, Radiant: 0 },
    total: 3,
    anyOwned: true,
  },
  icon: null,
  helps,
  pinnedRelated: false,
  rewards: helps.map((r) => ({ ...r, owned: false })),
  chanceSums: {},
  ...over,
});

describe("RelicRow (overlay row)", () => {
  it("tier badge, owned letters, helps truncated at 3", () => {
    render(<RelicRow entry={entry({})} />);
    const row = screen.getByTestId("relic-Axi A1");
    expect(row.textContent).toContain("Axi A1");
    expect(screen.getByTestId("relic-own-Axi A1").textContent).toBe("I2 · F1");
    expect(screen.getByTestId("relic-helps-Axi A1").textContent).toContain("+1 more");
    expect(row.textContent).not.toContain("Braton Prime Stock");
  });

  it("unknown tier, unknown state letter, not owned, nothing needed", () => {
    render(
      <RelicRow
        entry={entry({
          id: "Vetra Z9",
          tier: "Vetra",
          own: {
            states: { Mystery: 5 },
            total: 5,
            anyOwned: false,
          },
          helps: [],
        })}
      />,
    );
    const row = screen.getByTestId("relic-Vetra Z9");
    expect(screen.getByText("Vetra Z9").className).toContain("border-bg-raised text-muted"); // tier fallback
    // not owned -> label, not the letters
    expect(screen.getByTestId("relic-own-Vetra Z9").textContent).toBe("not owned");
    expect(row.textContent).toContain("nothing still needed");
    expect(screen.queryByTestId("relic-helps-Vetra Z9")).toBeNull();
  });

  it("unknown state letter keeps a ? counter when owned", () => {
    render(
      <RelicRow
        entry={entry({
          own: { states: { Mystery: 5 }, total: 5, anyOwned: true },
        })}
      />,
    );
    expect(screen.getByTestId("relic-Axi A1").textContent).toContain("?5");
  });

  it("relic art renders ahead of the badge when there is one", () => {
    render(<RelicRow entry={entry({ icon: "/art/F.png" })} />);
    const row = screen.getByTestId("relic-Axi A1");
    expect(row.querySelector("img")?.getAttribute("src")).toBe("wfc-icon://static/art/F.png");
    expect(row.firstElementChild?.tagName).toBe("IMG");
  });
});
