/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ExcludedView from "../../src/views/ExcludedView";
import { ENTRIES, clearBridge, installBridge } from "./completionFixtures";

afterEach(cleanup);

// Skana excluded after Ash Prime -> Skana is newest and sorts first.
const ashPrime = ENTRIES.find((e) => e.uniqueName === "/wf/ashprime");
const skana = ENTRIES.find((e) => e.uniqueName === "/w/skana");

describe("Excluded view", () => {
  it("renders the hidden cards newest first with a count line", async () => {
    installBridge(ENTRIES, [skana, ashPrime]);
    render(<ExcludedView />);
    expect(await screen.findByTestId("excluded-grid")).toBeTruthy();
    expect(screen.getByTestId("excluded-count").textContent).toContain("2 items hidden");
    const cards = screen.getAllByTestId(/^excluded-\/(wf|w)\//);
    expect(cards.map((c) => c.getAttribute("data-testid"))).toEqual([
      "excluded-/w/skana",
      "excluded-/wf/ashprime",
    ]);
  });

  it("Restore flips the toggle: the card leaves, the checklist gets it back", async () => {
    const bridge = installBridge(ENTRIES, [ashPrime]);
    render(<ExcludedView />);
    fireEvent.click(await screen.findByTestId("select-/wf/ashprime"));
    await screen.findByTestId("item-detail-/wf/ashprime");
    expect(screen.getByTestId("detail-restore-/wf/ashprime")).toBeTruthy();
    fireEvent.click(screen.getByTestId("detail-restore-/wf/ashprime"));
    await waitFor(() => expect(screen.queryByTestId("excluded-grid")).toBeNull());
    expect(screen.getByTestId("excluded-count").textContent).toContain("Nothing excluded");
    expect(bridge.calls).toContain("exclude:/wf/ashprime");
  });

  it("the popup offers Restore, not Exclude", async () => {
    installBridge(ENTRIES, [skana]);
    render(<ExcludedView />);
    fireEvent.click(await screen.findByTestId("select-/w/skana"));
    await screen.findByTestId("item-detail-/w/skana");
    expect(screen.queryByTestId("detail-exclude-/w/skana")).toBeNull();
    expect(screen.getByTestId("detail-restore-/w/skana")).toBeTruthy();
  });

  it("empty state explains where exclusions come from", async () => {
    installBridge(ENTRIES);
    render(<ExcludedView />);
    expect(await screen.findByTestId("excluded-count")).toBeTruthy();
    expect(screen.getByTestId("excluded-count").textContent).toContain("Nothing excluded");
    expect(screen.queryByTestId("excluded-grid")).toBeNull();
  });

  it("no bridge -> no rows, no crash", async () => {
    clearBridge();
    render(<ExcludedView />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    expect(screen.queryByTestId("excluded-grid")).toBeNull();
  });
});
