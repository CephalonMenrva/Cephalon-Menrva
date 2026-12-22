import { describe, expect, it } from "vitest";
import {
  LOGIN_COMPLETE_PATTERN,
  LOGIN_DEDUPE_MS,
  freshTailState,
  isLoginCompleteLine,
  pollEeLog,
  startEeLogWatcher,
  type EeFs,
} from "../../main/inventory/eeLog";

const LOGIN = "2026-12-03 10:00:00.123 GMT+0 Sys [Info]: MainMenu::LoginDone result=true";
const NOISE = "Sys [Info]: loading bundle /Lotus/Data.whatever";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("EE.log line patterns (M6.2)", () => {
  it("matches the login marker and nothing else", () => {
    expect(isLoginCompleteLine(LOGIN)).toBe(true);
    expect(isLoginCompleteLine("MainMenu::LoginDone result=false")).toBe(false);
    expect(isLoginCompleteLine("MainMenu::LoginDoneX result=true")).toBe(false);
    expect(isLoginCompleteLine(NOISE)).toBe(false);
    expect(LOGIN_COMPLETE_PATTERN.source).toContain("LoginDone");
  });
});

function fakeFs(initial = ""): EeFs & { append(s: string): void; text: () => string } {
  let text = initial;
  return {
    read: () => text,
    append: (s) => {
      text += s;
    },
    text: () => text,
  };
}

describe("EE.log tail poll (M6.2)", () => {
  it("fires once per login line, deduped inside the window", () => {
    const fs = fakeFs(LOGIN + "\n");
    const state = freshTailState();
    let logins = 0;
    pollEeLog(state, "EE.log", fs, () => logins++, 1_000);
    expect(logins).toBe(1);

    fs.append(LOGIN + "\n"); // duplicate line right after (menu re-entry)
    pollEeLog(state, "EE.log", fs, () => logins++, 2_000);
    expect(logins).toBe(1); // < 30 s window suppresses

    fs.append(LOGIN + "\n");
    pollEeLog(state, "EE.log", fs, () => logins++, 2_000 + LOGIN_DEDUPE_MS);
    expect(logins).toBe(2);
  });

  it("carries partial lines across polls (engine flushes mid-line)", () => {
    const fs = fakeFs("Sys [Info]: MainMenu::LoginDo");
    const state = freshTailState();
    let logins = 0;
    pollEeLog(state, "EE.log", fs, () => logins++, 1_000);
    expect(logins).toBe(0);
    fs.append("ne result=true\r\n"); // CRLF-terminated
    pollEeLog(state, "EE.log", fs, () => logins++, 1_000);
    expect(logins).toBe(1);
  });

  it("restart (log shrinks) re-reads from the start", () => {
    const fs = fakeFs("old".repeat(100) + "\n");
    const state = freshTailState();
    let logins = 0;
    pollEeLog(state, "EE.log", fs, () => logins++, 1_000);
    expect(fs.text().length).toBe(state.offset);
    // now the same state faces a brand-new, shorter file (game restart)
    let text = LOGIN + "\n";
    const small: EeFs = { read: () => text };
    pollEeLog(state, "EE.log", small, () => logins++, 5_000);
    expect(logins).toBe(1);
    text = ""; // sanity: reset path exercised the shrink branch
    pollEeLog(state, "EE.log", small, () => logins++, 6_000);
    expect(logins).toBe(1);
  });

  it("missing/unreadable log is a no-op", () => {
    const state = freshTailState();
    let logins = 0;
    pollEeLog(state, "EE.log", { read: () => null }, () => logins++, 1_000);
    expect(logins).toBe(0);
    expect(state.offset).toBe(0);
  });

  it("dispatches WM_ACTIVATEAPP focus flips when the hook is present", () => {
    const fs = fakeFs("7.012 Sys [Info]: WM_ACTIVATEAPP 1\n" + NOISE + "\n");
    const state = freshTailState();
    const focus: boolean[] = [];
    pollEeLog(
      state,
      "EE.log",
      fs,
      () => {},
      1_000,
      undefined,
      (f) => focus.push(f),
    );
    expect(focus).toEqual([true]);
    fs.append("43.570 Sys [Info]: WM_ACTIVATEAPP 0\r\n");
    pollEeLog(
      state,
      "EE.log",
      fs,
      () => {},
      2_000,
      undefined,
      (f) => focus.push(f),
    );
    expect(focus).toEqual([true, false]);
  });

  it("without the hook, focus lines are just noise", () => {
    const fs = fakeFs("7.012 Sys [Info]: WM_ACTIVATEAPP 1\n");
    const state = freshTailState();
    let logins = 0;
    pollEeLog(state, "EE.log", fs, () => logins++, 1_000);
    expect(logins).toBe(0);
    expect(state.offset).toBe(fs.text().length);
  });
});

describe("EE.log watcher (M6.2)", () => {
  it("tails from EOF: an old login in the existing log does not fire", async () => {
    const fs = fakeFs(LOGIN + "\n"); // login from a previous session
    let logins = 0;
    const stop = startEeLogWatcher({
      eeLogPath: "EE.log",
      fs,
      intervalMs: 1,
      onLogin: () => logins++,
      now: () => Date.now(),
    });
    await sleep(20);
    expect(logins).toBe(0);
    fs.append(LOGIN + "\n"); // fresh login while the app runs
    await sleep(20);
    expect(logins).toBe(1);
    stop();
    fs.append(LOGIN + "\n");
    await sleep(20);
    expect(logins).toBe(1); // stopped -> no more polls
  });

  it("no resolvable path -> inert stop()", () => {
    let logins = 0;
    const stop = startEeLogWatcher({ eeLogPath: null, onLogin: () => logins++ });
    stop();
    expect(logins).toBe(0);
  });

  it("picker open/close events reach the watcher callbacks", async () => {
    let ee = "old content that the EOF-start skips\n";
    const opens: Array<string | null> = [];
    let closes = 0;
    let clock = 1_000; // injected time: lets us pass the 800 ms echo window
    const stop = startEeLogWatcher({
      eeLogPath: "EE.log",
      fs: { read: () => ee },
      intervalMs: 1,
      onLogin: () => undefined,
      onPickerOpen: (t) => opens.push(t),
      onPickerClose: () => closes++,
      now: () => clock,
    });
    await sleep(10);
    ee += 'missionInfo: activeMissionTag = "VOIDT2"\n';
    ee += "ThemedProjectionManager.lua: LoadingCompleteEnd\n";
    await sleep(20);
    expect(opens).toEqual(["Meso"]);
    clock += 1_000; // past the entry-echo window (800 ms)
    ee += "InitMapping for all devices with bindings\n";
    await sleep(20);
    expect(closes).toBe(1);
    stop();
  });

  it("focus flips pass through to the overlay hook (M6.3b)", async () => {
    const fs = fakeFs();
    const focus: boolean[] = [];
    let logins = 0;
    const stop = startEeLogWatcher({
      eeLogPath: "EE.log",
      fs,
      intervalMs: 1,
      onLogin: () => logins++,
      onGameFocus: (f) => focus.push(f),
    });
    await sleep(20);
    fs.append("126.651 Sys [Info]: WM_ACTIVATEAPP 1\n");
    fs.append("165.419 Sys [Info]: WM_ACTIVATEAPP 0\n");
    await sleep(20);
    expect(focus).toEqual([true, false]);
    expect(logins).toBe(0); // focus lines are not logins
    stop();
  });

  it("real fs default on a missing path stays quiet (and uses the 500 ms default)", async () => {
    // no fs/interval injected: exercises the readFileSync default + POLL default
    let logins = 0;
    const stop = startEeLogWatcher({
      eeLogPath: "Z:/definitely-not-here/CephalonMenrva-test-EE.log",
      onLogin: () => logins++,
    });
    await sleep(20); // well inside the 500 ms default interval
    expect(logins).toBe(0);
    stop();
  });

  it("absent log at startup still catches the game once it starts", async () => {
    let text: string | null = null;
    let logins = 0;
    const stop = startEeLogWatcher({
      eeLogPath: "EE.log",
      fs: { read: () => text }, // file missing at first
      intervalMs: 1,
      onLogin: () => logins++,
      // now omitted -> real Date.now: fresh state always allows the first hit
    });
    await sleep(10);
    text = LOGIN + "\n"; // game just launched and logged in
    await sleep(20);
    expect(logins).toBe(1);
    stop();
  });
});
