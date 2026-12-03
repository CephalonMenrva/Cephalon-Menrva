/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import StatusBar from "../../src/app/StatusBar";

afterEach(cleanup);

describe("StatusBar", () => {
  it("shows the app version when the bridge is up", () => {
    render(<StatusBar bridge="ok" version="0.0.1" />);
    expect(screen.getByTestId("status-app").textContent).toBe("v0.0.1");
  });

  it("shows connecting / no-bridge states", () => {
    const first = render(<StatusBar bridge="loading" />);
    expect(screen.getByTestId("status-app").textContent).toBe("connecting…");
    first.unmount();
    render(<StatusBar bridge="no-bridge" />);
    expect(screen.getByTestId("status-app").textContent).toBe("no bridge");
  });

  it("has inventory + data segments for M2/M3 to wire", () => {
    render(<StatusBar bridge="ok" version="0.0.1" />);
    expect(screen.getByTestId("status-inventory").textContent).toContain("not connected");
    expect(screen.getByTestId("status-data").textContent).toContain("not loaded");
  });
});
