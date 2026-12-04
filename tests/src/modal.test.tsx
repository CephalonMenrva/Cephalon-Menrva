/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Modal from "../../src/app/Modal";

afterEach(cleanup);

describe("Modal overlay (popup plan)", () => {
  it("renders the panel inside a backdrop with matching test ids", () => {
    render(
      <Modal testId="x-modal" onClose={() => undefined}>
        <p>content</p>
      </Modal>,
    );
    expect(screen.getByTestId("x-modal-backdrop")).toBeTruthy();
    expect(screen.getByTestId("x-modal").textContent).toBe("content");
  });

  it("backdrop click and Escape close it; clicks inside the panel do not", () => {
    const onClose = vi.fn();
    render(
      <Modal testId="x-modal" onClose={onClose}>
        <button type="button">inner</button>
      </Modal>,
    );
    fireEvent.click(screen.getByText("inner"));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("x-modal-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("removes its key listener on unmount", () => {
    const onClose = vi.fn();
    const view = render(
      <Modal testId="x-modal" onClose={onClose}>
        <p>content</p>
      </Modal>,
    );
    view.unmount();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });
});
