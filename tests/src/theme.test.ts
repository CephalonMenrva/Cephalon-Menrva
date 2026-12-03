/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from "vitest";
import { applyTheme, getStoredTheme, initTheme, saveTheme } from "../../src/lib/theme";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("style");
  delete document.documentElement.dataset.theme;
});

describe("theme persistence", () => {
  it("defaults to Orokin Gold", () => {
    expect(getStoredTheme()).toBe("orokin-gold");
  });

  it("round-trips a saved choice", () => {
    saveTheme("midnight-blue");
    expect(getStoredTheme()).toBe("midnight-blue");
  });

  it("falls back to the default on a stored value that is not a preset", () => {
    localStorage.setItem("wf_theme", JSON.stringify("cyan-lasers"));
    expect(getStoredTheme()).toBe("orokin-gold");
  });
});

describe("applyTheme", () => {
  it("paints every color token onto the document root", () => {
    applyTheme("orokin-light");
    const style = document.documentElement.style;
    expect(style.getPropertyValue("--bg-base")).toBe("#f5f1e8");
    expect(style.getPropertyValue("--text-primary")).toBe("#1f2430");
    expect(style.getPropertyValue("--stage-mastered")).toBe("#15803d");
    expect(document.documentElement.dataset.theme).toBe("orokin-light");
  });

  it("initTheme applies the stored preset", () => {
    saveTheme("graphite");
    expect(initTheme()).toBe("graphite");
    expect(document.documentElement.style.getPropertyValue("--bg-base")).toBe("#141619");
  });
});
