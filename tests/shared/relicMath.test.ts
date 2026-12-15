import { describe, expect, it } from "vitest";
import {
  CONFIDENCE_LADDER,
  confidenceForRuns,
  expectedRuns,
  normalizeChance,
  runsForConfidence,
} from "../../shared/relicMath";

describe("relic odds math (M6.1d)", () => {
  it("solo Intact rare (p=0.02) matches the closed-form anchors", () => {
    expect(expectedRuns(0.02)).toBeCloseTo(50, 10);
    expect(runsForConfidence(0.02, 0.5)).toBe(35); // median
    expect(runsForConfidence(0.02, 0.9)).toBe(114);
    expect(runsForConfidence(0.02, 0.95)).toBe(149);
    expect(runsForConfidence(0.02, 0.99)).toBe(228);
  });

  it("solo Radiant rare (p=0.10) matches the closed-form anchors", () => {
    expect(expectedRuns(0.1)).toBeCloseTo(10, 10);
    expect(runsForConfidence(0.1, 0.5)).toBe(7);
    expect(runsForConfidence(0.1, 0.9)).toBe(22);
    expect(runsForConfidence(0.1, 0.95)).toBe(29);
    expect(runsForConfidence(0.1, 0.99)).toBe(44);
  });

  it("reproduces the wiki squad table for a 4-player Intact team", () => {
    // Void Relic/Math: team rare chance 1 - 0.98^4 = 7.76%, E = 12.9, N90 = 28.5
    const pTeam = 1 - 0.98 ** 4;
    expect(pTeam).toBeCloseTo(0.0776, 4);
    expect(expectedRuns(pTeam)).toBeCloseTo(12.9, 1);
    expect(runsForConfidence(pTeam, 0.9)).toBe(29); // ceil of 28.5
  });

  it("required runs are minimal: the ladder count reaches c, one less does not", () => {
    for (const c of CONFIDENCE_LADDER) {
      const n = runsForConfidence(0.02, c);
      expect(confidenceForRuns(0.02, n)).toBeGreaterThanOrEqual(c);
      expect(confidenceForRuns(0.02, n - 1)).toBeLessThan(c);
    }
    // 114 Intact cracks are the first count that reaches 90% confidence
    expect(confidenceForRuns(0.02, 114)).toBeGreaterThanOrEqual(0.9);
    expect(confidenceForRuns(0.02, 113)).toBeLessThan(0.9);
  });

  it("confidence grows with runs; required runs grow with confidence", () => {
    let prev = 0;
    for (const n of [1, 10, 50, 200]) {
      const c = confidenceForRuns(0.04, n);
      expect(c).toBeGreaterThan(prev);
      prev = c;
    }
    let prevRuns = 0;
    for (const c of CONFIDENCE_LADDER) {
      const r = runsForConfidence(0.04, c);
      expect(r).toBeGreaterThan(prevRuns);
      prevRuns = r;
    }
  });

  it("guards: zero/negative/NaN chance never succeeds, guaranteed chance is instant", () => {
    for (const p of [0, -0.5, NaN]) {
      expect(confidenceForRuns(p, 10)).toBe(0);
      expect(expectedRuns(p)).toBe(Infinity);
      expect(runsForConfidence(p, 0.9)).toBe(Infinity);
    }
    expect(confidenceForRuns(1, 5)).toBe(1);
    expect(expectedRuns(1)).toBe(1);
    expect(expectedRuns(1.5)).toBe(1); // above 100%: still one crack
    expect(runsForConfidence(1, 0.99)).toBe(1);
  });

  it("guards: run counts clamp at the edges", () => {
    expect(confidenceForRuns(0.02, 0)).toBe(0);
    expect(confidenceForRuns(0.02, -3)).toBe(0);
    expect(runsForConfidence(0.02, 0)).toBe(0);
    expect(runsForConfidence(0.02, -0.1)).toBe(0);
    expect(runsForConfidence(0.02, 1)).toBe(Infinity); // no finite count guarantees 100%
  });

  it("normalizeChance rescales gapped tables and refuses empty ones", () => {
    // Meso D1 upstream gap: five rewards summing to 74.66
    expect(normalizeChance(25.33, 74.66)).toBeCloseTo(25.33 / 74.66, 12);
    expect(normalizeChance(25.33, 100)).toBeCloseTo(0.2533, 12); // intact tables unchanged
    expect(normalizeChance(25.33, 0)).toBe(0);
    expect(normalizeChance(25.33, -1)).toBe(0);
  });
});
