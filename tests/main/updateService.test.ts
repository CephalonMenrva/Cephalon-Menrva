// main/update/service.ts — createUpdateService over a fake updater (M6.4b).
// The electron wiring (registerUpdateIpc) is v8-ignored in the service file.

import { describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({
  app: { isPackaged: false, getPath: () => "/tmp/wfc-test" },
  BrowserWindow: { getAllWindows: () => [] },
  ipcMain: { handle: () => undefined },
}));

import { createUpdateService, type UpdaterLike } from "../../main/update/service";
import type { UpdateStatus } from "../../shared/api";

class FakeUpdater implements UpdaterLike {
  autoDownload = true;
  private handlers = new Map<string, (arg?: unknown) => void>();
  checkForUpdates = vi.fn(async () => undefined);
  downloadUpdate = vi.fn(async () => undefined);
  quitAndInstall = vi.fn();
  on(event: string, cb: (arg?: unknown) => void): void {
    this.handlers.set(event, cb);
  }
  emit(event: string, arg?: unknown): void {
    this.handlers.get(event)?.(arg);
  }
}

function setup() {
  const updater = new FakeUpdater();
  const pushes: UpdateStatus[] = [];
  const svc = createUpdateService({ updater, broadcast: (s) => pushes.push(s) });
  return { updater, pushes, svc };
}

describe("createUpdateService", () => {
  it("disables silent auto-download and initial state is idle", () => {
    const { updater, svc } = setup();
    expect(updater.autoDownload).toBe(false);
    expect(svc.getStatus()).toEqual({ kind: "idle" });
  });

  it("updater events fold into pushed statuses", () => {
    const { updater, pushes, svc } = setup();
    updater.emit("checking-for-update");
    updater.emit("update-available", { version: "0.2.0", releaseNotes: "notes" });
    updater.emit("download-progress", { percent: 50 });
    updater.emit("update-downloaded", { version: "0.2.0" });
    updater.emit("update-not-available", { version: "0.1.0" });
    expect(pushes.map((p) => p.kind)).toEqual([
      "checking",
      "available",
      "downloading",
      "downloaded",
      "not-available",
    ]);
    expect(svc.getStatus()).toEqual({ kind: "not-available", current: "0.1.0" });
  });

  it("event payloads may be missing fields (defensive normalization)", () => {
    const { updater, svc } = setup();
    updater.emit("update-available", undefined);
    expect(svc.getStatus()).toEqual({ kind: "available", version: "", releaseNotes: null });
    updater.emit("download-progress", undefined); // version "" -> ignored
    expect(svc.getStatus().kind).toBe("available");
    updater.emit("update-not-available", undefined);
    expect(svc.getStatus()).toEqual({ kind: "not-available", current: "" });
    updater.emit("update-downloaded"); // missing payload entirely
    expect(svc.getStatus()).toEqual({ kind: "downloaded", version: "" });
  });

  it("check() folds checking, then a rejecting checkForUpdates folds error", async () => {
    const { updater, svc, pushes } = setup();
    updater.checkForUpdates = vi.fn().mockRejectedValue(new Error("no latest.yml"));
    const s = await svc.check();
    expect(s).toEqual({ kind: "error", message: "no latest.yml" });
    expect(pushes.map((p) => p.kind)).toEqual(["checking", "error"]);
  });

  it("check() non-Error rejection stringifies", async () => {
    const { updater, svc } = setup();
    updater.checkForUpdates = vi.fn().mockRejectedValue("boom");
    expect(await svc.check()).toEqual({ kind: "error", message: "boom" });
  });

  it("check() is deduped while in flight", async () => {
    const { updater, svc, pushes } = setup();
    let release!: () => void;
    updater.checkForUpdates = vi.fn(() => new Promise<void>((r) => (release = r)));
    const p1 = svc.check();
    const p2 = svc.check(); // in-flight: returns current snapshot, no second check
    release();
    await Promise.all([p1, p2]);
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);
    expect(pushes.filter((p) => p.kind === "checking")).toHaveLength(1);
  });

  it("download() only acts on an available update; failures fold error", async () => {
    const { updater, svc } = setup();
    expect(await svc.download()).toEqual({ kind: "idle" }); // nothing pending
    expect(updater.downloadUpdate).not.toHaveBeenCalled();

    updater.emit("update-available", { version: "0.2.0", releaseNotes: null });
    updater.downloadUpdate = vi.fn().mockRejectedValue(new Error("403"));
    expect(await svc.download()).toEqual({ kind: "error", message: "403" });
    expect(updater.downloadUpdate).toHaveBeenCalledTimes(1);
  });

  it("install() only acts once the update is downloaded", () => {
    const { updater, svc } = setup();
    svc.install();
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
    updater.emit("error", "kaboom"); // error event path + Error-vs-string branch
    expect(svc.getStatus()).toEqual({ kind: "error", message: "kaboom" });
    updater.emit("update-downloaded", { version: "0.2.0" });
    svc.install();
    expect(updater.quitAndInstall).toHaveBeenCalledTimes(1);
  });
});
