/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import TitleBar from "../../src/app/TitleBar";

afterEach(() => {
  cleanup();
  delete (window as { api?: unknown }).api;
});

describe("TitleBar", () => {
  it("drives window controls through the bridge", () => {
    const api = { windowMinimize: vi.fn(), windowMaximize: vi.fn(), windowClose: vi.fn() };
    (window as { api?: unknown }).api = api;

    render(<TitleBar />);
    fireEvent.click(screen.getByRole("button", { name: "Minimize" }));
    fireEvent.click(screen.getByRole("button", { name: "Maximize" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(api.windowMinimize).toHaveBeenCalledTimes(1);
    expect(api.windowMaximize).toHaveBeenCalledTimes(1);
    expect(api.windowClose).toHaveBeenCalledTimes(1);
  });

  it("is clickable without a bridge (browser preview)", () => {
    render(<TitleBar />);
    expect(() => fireEvent.click(screen.getByRole("button", { name: "Close" }))).not.toThrow();
  });

  it("shows the wordmark", () => {
    render(<TitleBar />);
    expect(screen.getByTestId("titlebar").textContent).toContain("COMPLETIONIST");
  });
});
