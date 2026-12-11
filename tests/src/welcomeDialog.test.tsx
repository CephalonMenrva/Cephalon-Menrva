/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import WelcomeDialog from "../../src/app/WelcomeDialog";
import { DEFAULT_SETTINGS, type AppSettings } from "../../shared/api";

afterEach(cleanup);

function setup(overrides: Partial<AppSettings> = {}) {
  const settings: AppSettings = { ...DEFAULT_SETTINGS, ...overrides };
  const onDone = vi.fn();
  render(<WelcomeDialog settings={settings} onDone={onDone} />);
  return { onDone };
}

describe("WelcomeDialog (first-run gate)", () => {
  it("asks both questions with the current values pre-selected", () => {
    setup();
    expect(screen.getByTestId("welcome-dialog")).toBeTruthy();
    expect(screen.getByTestId("welcome-scan-note").textContent).toContain("End User License");
    expect(screen.getByTestId("welcome-colorblind-note").textContent).toContain("blue");
    // defaults: consent denied, standard palette
    expect(screen.getByTestId("welcome-scan-decline").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("welcome-scan-allow").getAttribute("aria-checked")).toBe("false");
    expect(screen.getByTestId("welcome-colorblind-off").getAttribute("aria-checked")).toBe("true");
  });

  it("seeds the picks from settings that already carry answers", () => {
    setup({ scanConsent: true, colorBlindRings: true });
    expect(screen.getByTestId("welcome-scan-allow").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("welcome-colorblind-on").getAttribute("aria-checked")).toBe("true");
  });

  it("Get started commits both picks plus welcomeAsked in one patch", () => {
    const { onDone } = setup();
    fireEvent.click(screen.getByTestId("welcome-scan-allow"));
    fireEvent.click(screen.getByTestId("welcome-colorblind-on"));
    fireEvent.click(screen.getByTestId("welcome-done"));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({
      scanConsent: true,
      colorBlindRings: true,
      welcomeAsked: true,
    });
  });

  it("Get started without flipping anything keeps the current values", () => {
    const { onDone } = setup({ scanConsent: true });
    fireEvent.click(screen.getByTestId("welcome-done"));
    expect(onDone).toHaveBeenCalledWith({
      scanConsent: true,
      colorBlindRings: false,
      welcomeAsked: true,
    });
  });

  it("picks are local until confirmed: Skip drops uncommitted toggles", () => {
    const { onDone } = setup();
    fireEvent.click(screen.getByTestId("welcome-scan-allow"));
    fireEvent.click(screen.getByTestId("welcome-colorblind-on"));
    fireEvent.click(screen.getByTestId("welcome-skip"));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({ welcomeAsked: true });
  });

  it("backdrop click and Escape both exit as a skip", () => {
    const { onDone } = setup();
    fireEvent.click(screen.getByTestId("welcome-dialog-backdrop"));
    expect(onDone).toHaveBeenLastCalledWith({ welcomeAsked: true });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onDone).toHaveBeenLastCalledWith({ welcomeAsked: true });
    expect(onDone).toHaveBeenCalledTimes(2);
  });
});