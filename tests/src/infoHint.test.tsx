/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import InfoHint from "../../src/app/InfoHint";

afterEach(cleanup);

const TEXT = "Drag the panel to move it — the position is remembered.";

function renderHint(): void {
  render(<InfoHint testId="hint" label="About the thing" text={TEXT} />);
}

describe("InfoHint", () => {
  it("reveals the text on hover and hides it again on leave", () => {
    renderHint();
    const button = screen.getByTestId("hint");
    expect(button.textContent).toBe("ⓘ");
    expect(button.getAttribute("aria-label")).toBe("About the thing");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("tooltip")).toBeNull();

    fireEvent.mouseEnter(button);
    const tooltip = screen.getByTestId("hint-tooltip");
    expect(tooltip.getAttribute("role")).toBe("tooltip");
    expect(tooltip.textContent).toBe(TEXT);
    expect(button.getAttribute("aria-expanded")).toBe("true");

    fireEvent.mouseLeave(button);
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("reveals on keyboard focus and hides on blur (no mouse needed)", () => {
    renderHint();
    const button = screen.getByTestId("hint");
    fireEvent.focus(button);
    expect(screen.getByTestId("hint-tooltip").textContent).toBe(TEXT);
    fireEvent.blur(button);
    expect(screen.queryByTestId("hint-tooltip")).toBeNull();
  });
});
