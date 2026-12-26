/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import RingLegend from "../../src/app/RingLegend";

afterEach(cleanup);

describe("RingLegend (color-ring guide)", () => {
  it("normal palette explains the three stage rings", () => {
    render(<RingLegend testId="legend" />);
    const legend = screen.getByTestId("legend");
    expect(legend.textContent).toContain("Mastered");
    expect(legend.textContent).toContain("Blueprint or parts owned");
    expect(legend.textContent).toContain("Blueprint missing");
    // Swatches reuse the real card ring classes (stageRingClass).
    expect(legend.innerHTML).toContain("ring-success");
    expect(legend.innerHTML).toContain("ring-warning");
    expect(legend.innerHTML).toContain("ring-danger");
    expect(legend.innerHTML).not.toContain("ring-info");
    expect(legend.innerHTML).not.toContain("ring-orange");
  });

  it("color-blind palette swaps mastered -> info and missing -> orange", () => {
    render(<RingLegend colorBlind testId="legend" />);
    const legend = screen.getByTestId("legend");
    expect(legend.innerHTML).toContain("ring-info");
    expect(legend.innerHTML).toContain("ring-orange");
    // Yellow (partial) is unaffected by red-green color blindness.
    expect(legend.innerHTML).toContain("ring-warning");
    expect(legend.innerHTML).not.toContain("ring-success");
    expect(legend.innerHTML).not.toContain("ring-danger");
  });

  it("applies the caller's className", () => {
    render(<RingLegend className="mt-2 shrink-0" />);
    expect(screen.getByText("Mastered").closest("p")?.className).toContain("mt-2 shrink-0");
  });
});
