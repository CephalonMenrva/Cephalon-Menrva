/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import RelicDetail from "../../src/app/RelicDetail";
import type { RelicEntry, RelicReward, RelicRewardView, RelicState } from "../../shared/api";

afterEach(cleanup);

const reward = (
  itemName: string,
  chances: Partial<Record<RelicState, number>>,
  chance: number | null,
  rarity: string | null = "Rare",
): RelicReward => ({ itemName, key: itemName.toLowerCase(), rarity, chance, chances });

/** A table reward as the view serves it, with the owned flag set. */
const drop = (r: RelicReward, owned = false): RelicRewardView => ({ ...r, owned });

const entry = (over: Partial<RelicEntry>): RelicEntry => ({
  id: "Axi A1",
  tier: "Axi",
  table: "A1",
  own: { states: {}, total: 0, anyOwned: false },
  icon: null,
  helps: [],
  pinnedRelated: false,
  rewards: [],
  chanceSums: { Exceptional: 100, Intact: 100, Flawless: 100, Radiant: 100 },
  ...over,
});

// Axi A1-style rare part: the canonical 2/4/6/10 refinement ladder.
const rare = reward(
  "Braton Prime Stock",
  { Intact: 2, Exceptional: 4, Flawless: 6, Radiant: 10 },
  2,
);
const RARE = "relic-odds-summary-Axi A1-braton prime stock";

describe("RelicDetail odds panel (M6.1d)", () => {
  it("collapsed summary uses the default state (Intact when nothing is owned)", () => {
    render(<RelicDetail entry={entry({ rewards: [drop(rare)] })} onClose={() => undefined} />);
    expect(screen.getByTestId(RARE).textContent).toBe("Rare · ≈50 runs · 90% ≤114 (Intact)");
    expect(screen.queryByTestId("relic-odds-Axi A1-braton prime stock")).toBeNull();
  });

  it("? toggle opens the confidence ladder; clicking again collapses", () => {
    render(<RelicDetail entry={entry({ rewards: [drop(rare)] })} onClose={() => undefined} />);
    const toggle = screen.getByTestId("relic-odds-toggle-Axi A1-braton prime stock");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const panel = screen.getByTestId("relic-odds-Axi A1-braton prime stock");
    expect(screen.getByTestId("relic-odds-rate-Axi A1-braton prime stock").textContent).toBe(
      "2% per Intact crack",
    );
    // Average + the 50/90/95/99 ladder for p = 0.02.
    expect(within(panel).getByText("50 runs").tagName).toBe("DD");
    expect(within(panel).getByText("35 runs")).toBeTruthy();
    expect(within(panel).getByText("114 runs")).toBeTruthy();
    expect(within(panel).getByText("149 runs")).toBeTruthy();
    expect(within(panel).getByText("228 runs")).toBeTruthy();
    // Nothing owned -> no forward line.
    expect(screen.queryByTestId("relic-odds-owned-Axi A1-braton prime stock")).toBeNull();
    fireEvent.click(toggle);
    expect(screen.queryByTestId("relic-odds-Axi A1-braton prime stock")).toBeNull();
  });

  it("defaults to the best owned state and shows the forward line", () => {
    render(
      <RelicDetail
        entry={entry({
          own: { states: { Radiant: 2 }, total: 2, anyOwned: true },
          rewards: [drop(rare)],
        })}
        onClose={() => undefined}
      />,
    );
    expect(screen.getByTestId(RARE).textContent).toBe("Rare · ≈10 runs · 90% ≤22 (Radiant)");
    fireEvent.click(screen.getByTestId("relic-odds-toggle-Axi A1-braton prime stock"));
    expect(screen.getByTestId("relic-odds-rate-Axi A1-braton prime stock").textContent).toBe(
      "10% per Radiant crack",
    );
    expect(screen.getByTestId("relic-odds-owned-Axi A1-braton prime stock").textContent).toBe(
      "You own 2 Radiant → 19.0% chance at least one has it.",
    );
    const panel = screen.getByTestId("relic-odds-Axi A1-braton prime stock");
    expect(within(panel).getByText("7 runs")).toBeTruthy(); // median
    expect(within(panel).getByText("44 runs")).toBeTruthy(); // 99%
    const radiantBtn = screen.getByTestId("relic-odds-state-Axi A1-braton prime stock-Radiant");
    expect(radiantBtn.getAttribute("aria-pressed")).toBe("true");
    expect(radiantBtn.textContent).toBe("R 2"); // letter + owned count
  });

  it("state selector switches the odds and the collapsed summary follows the pick", () => {
    render(
      <RelicDetail
        entry={entry({
          own: { states: { Radiant: 2 }, total: 2, anyOwned: true },
          rewards: [drop(rare)],
        })}
        onClose={() => undefined}
      />,
    );
    fireEvent.click(screen.getByTestId("relic-odds-toggle-Axi A1-braton prime stock"));
    fireEvent.click(screen.getByTestId("relic-odds-state-Axi A1-braton prime stock-Flawless"));
    expect(screen.getByTestId("relic-odds-rate-Axi A1-braton prime stock").textContent).toBe(
      "6% per Flawless crack",
    );
    expect(screen.queryByTestId("relic-odds-owned-Axi A1-braton prime stock")).toBeNull(); // 0 Flawless
    expect(
      within(screen.getByTestId("relic-odds-Axi A1-braton prime stock")).getByText("38 runs"),
    ).toBeTruthy(); // N90 at p = 0.06
    fireEvent.click(screen.getByTestId("relic-odds-toggle-Axi A1-braton prime stock"));
    expect(screen.getByTestId(RARE).textContent).toBe("Rare · ≈17 runs · 90% ≤38 (Flawless)");
  });

  it("ETERNA-style reward: only Intact offered, gapped table normalized", () => {
    const relay = reward("Eterna Relay", { Intact: 9.5 }, 9.5);
    render(
      <RelicDetail
        entry={entry({
          id: "Requiem ETERNA",
          tier: "Requiem",
          table: "ETERNA",
          chanceSums: { Intact: 76 },
          rewards: [drop(relay)],
        })}
        onClose={() => undefined}
      />,
    );
    expect(screen.getByTestId("relic-odds-summary-Requiem ETERNA-eterna relay").textContent).toBe(
      "Rare · ≈8 runs · 90% ≤18 (Intact)",
    );
    fireEvent.click(screen.getByTestId("relic-odds-toggle-Requiem ETERNA-eterna relay"));
    expect(screen.getByTestId("relic-odds-rate-Requiem ETERNA-eterna relay").textContent).toBe(
      "9.5% per Intact crack — table sums to 76%, odds normalized",
    );
    const panel = screen.getByTestId("relic-odds-Requiem ETERNA-eterna relay");
    expect(
      within(panel).getByTestId("relic-odds-state-Requiem ETERNA-eterna relay-Intact"),
    ).toBeTruthy();
    for (const s of ["Exceptional", "Flawless", "Radiant"])
      expect(screen.queryByTestId(`relic-odds-state-Requiem ETERNA-eterna relay-${s}`)).toBeNull();
  });

  it("legacy row without per-state data keeps the plain tag and no toggle", () => {
    const legacy = reward("Ash Prime Chassis", {}, 13.5);
    render(<RelicDetail entry={entry({ rewards: [drop(legacy)] })} onClose={() => undefined} />);
    expect(screen.getByTestId("relic-detail-rewards-Axi A1").textContent).toContain("13.5% (Intact)");
    expect(screen.queryByTestId("relic-odds-toggle-Axi A1-ash prime chassis")).toBeNull();
    expect(screen.queryByTestId("relic-odds-summary-Axi A1-ash prime chassis")).toBeNull();
  });

  it("null Intact chance: no odds panel even with per-state data", () => {
    const odd = reward("Mystery Part", { Intact: 2, Radiant: 10 }, null, null);
    render(<RelicDetail entry={entry({ rewards: [drop(odd)] })} onClose={() => undefined} />);
    expect(screen.queryByTestId("relic-odds-toggle-Axi A1-mystery part")).toBeNull();
    expect(screen.queryByTestId("relic-odds-summary-Axi A1-mystery part")).toBeNull();
  });

  it("zero chances degrade to a data-gap note, not broken math", () => {
    const broken = reward("Broken Part", { Intact: 0 }, 0.5, "Common");
    render(
      <RelicDetail
        entry={entry({ chanceSums: { Intact: 0 }, rewards: [drop(broken)] })}
        onClose={() => undefined}
      />,
    );
    expect(screen.getByTestId("relic-odds-summary-Axi A1-broken part").textContent).toBe(
      "Common · never drops from this relic",
    );
    fireEvent.click(screen.getByTestId("relic-odds-toggle-Axi A1-broken part"));
    expect(screen.getByTestId("relic-odds-Axi A1-broken part").textContent).toContain(
      "No usable Intact chance for this reward — upstream data gap.",
    );
  });

  it("owned rewards show a ✓ indicator and no odds controls", () => {
    // Full-list UX: what you already have stays visible but marked, and the
    // farming odds (runs until it drops) are pointless for it.
    const receiver = reward("Braton Prime Receiver", { Intact: 8 }, 8, "Common");
    render(
      <RelicDetail
        entry={entry({ rewards: [drop(rare), drop(receiver, true)] })}
        onClose={() => undefined}
      />,
    );
    expect(screen.getByTestId("relic-owned-Axi A1-braton prime receiver").textContent).toBe(
      "✓ owned",
    );
    expect(screen.queryByTestId("relic-odds-toggle-Axi A1-braton prime receiver")).toBeNull();
    expect(screen.queryByTestId("relic-odds-summary-Axi A1-braton prime receiver")).toBeNull();
    // The plain rarity/chance tag still rides along for reference.
    expect(
      within(screen.getByTestId("relic-detail-rewards-Axi A1")).getByText(/8% \(Intact\)/),
    ).toBeTruthy();
    // ...while the still-needed reward keeps its odds treatment.
    expect(screen.getByTestId(RARE).textContent).toBe("Rare · ≈50 runs · 90% ≤114 (Intact)");
  });

  it("no drop data at all -> a note instead of an empty list", () => {
    render(<RelicDetail entry={entry()} onClose={() => undefined} />);
    expect(screen.getByText("No drop data recorded for this relic.")).toBeTruthy();
  });
});
