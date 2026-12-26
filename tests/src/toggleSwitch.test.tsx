/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ToggleSwitch from "../../src/app/ToggleSwitch";

afterEach(cleanup);

describe("ToggleSwitch (settings on/off -> toggle conversion)", () => {
  it("off state: role=switch, aria-checked=false, 'Off' text, flips on click", () => {
    const onChange = vi.fn();
    render(
      <ToggleSwitch testId="sw" label="Run in background" checked={false} onChange={onChange} />,
    );
    const sw = screen.getByTestId("sw");
    expect(sw.getAttribute("role")).toBe("switch");
    expect(sw.getAttribute("aria-checked")).toBe("false");
    expect(sw.getAttribute("aria-label")).toBe("Run in background");
    expect(sw.textContent).toBe("Off");
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("on state: aria-checked=true, 'On' text, flips back on click", () => {
    const onChange = vi.fn();
    render(<ToggleSwitch testId="sw" label="Show status rings" checked onChange={onChange} />);
    const sw = screen.getByTestId("sw");
    expect(sw.getAttribute("aria-checked")).toBe("true");
    expect(sw.textContent).toBe("On");
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("disabled renders the disabled attribute and dims", () => {
    render(
      <ToggleSwitch testId="sw" label="Color-blind" checked={false} disabled onChange={vi.fn()} />,
    );
    const sw = screen.getByTestId("sw");
    expect(sw.hasAttribute("disabled")).toBe(true);
    expect(sw.className).toContain("disabled:opacity-50");
  });
});
