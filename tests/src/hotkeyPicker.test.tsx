/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import HotkeyPicker from "../../src/app/HotkeyPicker";
import { DEFAULT_OVERLAY_HOTKEY, type OverlayHotkeyResult } from "../../shared/hotkey";

afterEach(cleanup);

const okSet = vi.fn(async (combo: string): Promise<OverlayHotkeyResult> => ({
  ok: true,
  hotkey: combo,
}));
const takenSet = vi.fn(async (): Promise<OverlayHotkeyResult> => ({
  ok: false,
  reason: "taken",
}));

beforeEach(() => {
  okSet.mockClear();
  takenSet.mockClear();
});

describe("HotkeyPicker (Settings -> Relic helper overlay)", () => {
  it("the preset button commits the default combo", async () => {
    render(<HotkeyPicker value="CommandOrControl+Alt+K" disabled={false} onSet={okSet} />);
    fireEvent.click(screen.getByTestId("overlay-hotkey-default"));
    await waitFor(() => expect(okSet).toHaveBeenCalledWith(DEFAULT_OVERLAY_HOTKEY));
    expect(screen.queryByTestId("overlay-hotkey-error")).toBeNull();
  });

  it("a rejected preset reports why", async () => {
    render(<HotkeyPicker value={DEFAULT_OVERLAY_HOTKEY} disabled={false} onSet={takenSet} />);
    fireEvent.click(screen.getByTestId("overlay-hotkey-default"));
    expect((await screen.findByTestId("overlay-hotkey-error")).textContent).toContain(
      "already used",
    );
  });

  it("the recorder captures a custom combo and stops on success", async () => {
    render(<HotkeyPicker value={DEFAULT_OVERLAY_HOTKEY} disabled={false} onSet={okSet} />);
    fireEvent.click(screen.getByTestId("overlay-hotkey-custom"));
    const custom = screen.getByTestId("overlay-hotkey-custom");
    expect(custom.textContent).toBe("Press keys… (Esc cancels)");
    await act(async () => {
      fireEvent.keyDown(custom, { key: "k", ctrlKey: true, altKey: true });
    });
    await waitFor(() => expect(okSet).toHaveBeenCalledWith("CommandOrControl+Alt+k"));
    expect(screen.getByTestId("overlay-hotkey-custom").textContent).toBe("Custom…");
    expect(screen.queryByTestId("overlay-hotkey-error")).toBeNull();
  });

  it("a taken custom combo keeps the recorder open with the conflict named", async () => {
    render(<HotkeyPicker value={DEFAULT_OVERLAY_HOTKEY} disabled={false} onSet={takenSet} />);
    fireEvent.click(screen.getByTestId("overlay-hotkey-custom"));
    const custom = screen.getByTestId("overlay-hotkey-custom");
    await act(async () => {
      fireEvent.keyDown(custom, { key: "k", ctrlKey: true, altKey: true });
    });
    expect((await screen.findByTestId("overlay-hotkey-error")).textContent).toContain(
      "Ctrl+Alt+K is already used",
    );
    expect(screen.getByTestId("overlay-hotkey-custom").textContent).toBe(
      "Press keys… (Esc cancels)",
    );
  });

  it("Shift-only combos never reach main — the modifier hint shows instead", async () => {
    render(<HotkeyPicker value={DEFAULT_OVERLAY_HOTKEY} disabled={false} onSet={okSet} />);
    fireEvent.click(screen.getByTestId("overlay-hotkey-custom"));
    const custom = screen.getByTestId("overlay-hotkey-custom");
    await act(async () => {
      fireEvent.keyDown(custom, { key: "k", shiftKey: true });
    });
    expect(okSet).not.toHaveBeenCalled();
    expect((await screen.findByTestId("overlay-hotkey-error")).textContent).toContain(
      "Include Ctrl, Alt or Win",
    );
  });

  it("Escape cancels recording without committing", () => {
    render(<HotkeyPicker value={DEFAULT_OVERLAY_HOTKEY} disabled={false} onSet={okSet} />);
    fireEvent.click(screen.getByTestId("overlay-hotkey-custom"));
    fireEvent.keyDown(screen.getByTestId("overlay-hotkey-custom"), { key: "Escape" });
    expect(screen.getByTestId("overlay-hotkey-custom").textContent).toBe("Custom…");
    expect(okSet).not.toHaveBeenCalled();
  });

  it("unsupported keys are ignored while recording", () => {
    render(<HotkeyPicker value={DEFAULT_OVERLAY_HOTKEY} disabled={false} onSet={okSet} />);
    fireEvent.click(screen.getByTestId("overlay-hotkey-custom"));
    const custom = screen.getByTestId("overlay-hotkey-custom");
    fireEvent.keyDown(custom, { key: ";", ctrlKey: true });
    expect(custom.textContent).toBe("Press keys… (Esc cancels)");
    expect(okSet).not.toHaveBeenCalled();
  });

  it("clicking away ends the recording", () => {
    render(<HotkeyPicker value={DEFAULT_OVERLAY_HOTKEY} disabled={false} onSet={okSet} />);
    fireEvent.click(screen.getByTestId("overlay-hotkey-custom"));
    fireEvent.blur(screen.getByTestId("overlay-hotkey-custom"));
    expect(screen.getByTestId("overlay-hotkey-custom").textContent).toBe("Custom…");
  });

  it("both buttons are disabled while settings are unavailable", () => {
    render(<HotkeyPicker value={DEFAULT_OVERLAY_HOTKEY} disabled onSet={okSet} />);
    expect(screen.getByTestId("overlay-hotkey-default").hasAttribute("disabled")).toBe(true);
    expect(screen.getByTestId("overlay-hotkey-custom").hasAttribute("disabled")).toBe(true);
  });
});
