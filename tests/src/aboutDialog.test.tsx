/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import AboutDialog from "../../src/app/AboutDialog";
import type { WfcApi } from "../../shared/api";

const calls: string[] = [];

afterEach(() => {
  cleanup();
  calls.length = 0;
  Object.defineProperty(window, "api", { value: undefined, configurable: true });
});

describe("AboutDialog (ⓘ beside the settings cog)", () => {
  it("shows the version, WFHelper attribution and the DE disclaimer", () => {
    render(<AboutDialog version="0.3.0" onClose={() => undefined} />);
    const line = screen.getByTestId("about-line");
    expect(line.textContent).toContain("Cephalon Menrva v0.3.0");
    expect(line.textContent).toContain("WFHelper");
    expect(screen.getByTestId("about-disclaimer").textContent).toContain(
      "not affiliated with, endorsed by, or sponsored by Digital Extremes",
    );
  });

  it("before the ping resolves, the line omits the version cleanly", () => {
    render(<AboutDialog onClose={() => undefined} />);
    expect(screen.getByTestId("about-line").textContent).toContain("Cephalon Menrva — an");
  });

  it("WFHelper link opens the system browser; without a bridge it is a no-op", async () => {
    const api: Partial<WfcApi> = {
      openExternal: async (url: string) => {
        calls.push(`open:${url}`);
      },
    };
    Object.defineProperty(window, "api", { value: undefined, configurable: true });
    render(<AboutDialog version="0.3.0" onClose={() => undefined} />);
    fireEvent.click(screen.getByTestId("about-wfhelper-link")); // no bridge: no-op
    expect(calls).toHaveLength(0);
    Object.defineProperty(window, "api", { value: api, configurable: true });
    fireEvent.click(screen.getByTestId("about-wfhelper-link"));
    await waitFor(() => expect(calls).toContain("open:https://github.com/WFHelper/wfhelper"));
  });

  it("discloses the MIT code license and the OFL font licenses verbatim", () => {
    render(<AboutDialog version="0.3.0" onClose={() => undefined} />);
    // Both disclosures start closed: the texts are in the DOM (rendered but
    // hidden by <details>) so assert content, not visibility.
    expect(screen.getByTestId("about-license-text").textContent).toContain("MIT License");
    expect(screen.getByTestId("about-license-text").textContent).toContain(
      "Copyright (c) 2026 Cephalon Menrva contributors",
    );
    const fonts = screen.getByTestId("about-fonts-text").textContent ?? "";
    expect(fonts).toContain("Barlow");
    expect(fonts).toContain("Rajdhani");
    expect(fonts.match(/SIL Open Font License/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("closes from the Close button, the backdrop and Escape", () => {
    const onClose = vi.fn();
    render(<AboutDialog version="0.3.0" onClose={onClose} />);
    fireEvent.click(screen.getByTestId("about-close"));
    fireEvent.click(screen.getByTestId("about-dialog-backdrop"));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
