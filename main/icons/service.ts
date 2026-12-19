// main/icons/service.ts — protocol handler glue (M6.5d). Everything else in
// this file is the Electron boundary (v8-ignored); the URL->Response path is
// pure given a resolve fn, so it gets its own unit test.

import { app, BrowserWindow, ipcMain, protocol } from "electron";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { IPC } from "../../shared/ipcChannels";
import type { IconPrefetchProgress } from "../../shared/api";
import type { DataService } from "../data/service";
import {
  ICON_BASE_DEFAULT,
  ICON_SCHEME,
  NegativeCache,
  parseIconHashes,
  parseIconUrl,
  PUBLIC_EXPORT_BASE_DEFAULT,
  resolveIcon,
  WIKI_ICON_BASE_DEFAULT,
  type IconResult,
} from "./iconCache";
import { prefetchIcons } from "./prefetch";

/* v8 ignore start */ // Electron/fs boundary: paths, scheme registration, IPC wiring.
// Behavioural coverage: pure iconCache.ts + prefetch.ts, protocol handler
// below via iconProtocol.test.ts.

const PREFETCH_CONCURRENCY = 6;

export function registerIconScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: ICON_SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
    },
  ]);
}
/* v8 ignore stop */

/** URL -> HTTP response for one wfc-icon:// request (pure; unit-tested). */
export async function iconProtocolResponse(
  url: string,
  resolve: (slug: string) => Promise<IconResult>,
): Promise<Response> {
  const slug = parseIconUrl(url);
  if (slug === null) return new Response("bad icon request", { status: 400 });
  const result = await resolve(slug);
  if (result.kind !== "ok") return new Response("icon not available", { status: 404 });
  return new Response(Buffer.from(result.data), {
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=86400",
    },
  });
}

export interface IconService {
  prefetch(): Promise<IconPrefetchProgress>;
  clearCache(): Promise<void>;
}

/* v8 ignore start */
export function registerIconService(data: DataService): IconService {
  const cacheDir = path.join(app.getPath("userData"), "icon-cache");
  const negative = new NegativeCache();
  const base = process.env.WFC_ICON_BASE ?? ICON_BASE_DEFAULT;
  const publicExportBase = process.env.WFC_ICON_FALLBACK_BASE ?? PUBLIC_EXPORT_BASE_DEFAULT;
  const wikiBase = process.env.WFC_ICON_WIKI_BASE ?? WIKI_ICON_BASE_DEFAULT;

  // slug -> DE content hash (bundled by db:build from PEP's ExportImages).
  // Loaded lazily and memoized; a missing/corrupt resource degrades to
  // mirror-only fetching, exactly the pre-fallback behaviour.
  let hashesPromise: Promise<Map<string, string>> | null = null;
  const getHashes = (): Promise<Map<string, string>> => {
    hashesPromise ??= (async () => {
      const candidates = [
        path.join(process.resourcesPath ?? "", "resources", "icon-hashes.json"),
        path.join(process.resourcesPath ?? "", "icon-hashes.json"),
        path.join(app.getAppPath(), "resources", "icon-hashes.json"), // dev checkout
      ];
      for (const p of candidates) {
        try {
          return parseIconHashes(JSON.parse(await readFile(p, "utf8")));
        } catch {
          // try the next candidate location
        }
      }
      return new Map<string, string>();
    })();
    return hashesPromise;
  };

  const deps = {
    cachePathFor: (file: string) => path.join(cacheDir, file),
    readFile: async (p: string) => {
      try {
        return new Uint8Array(await readFile(p));
      } catch {
        return null; // cache miss is the normal path
      }
    },
    writeFile: async (p: string, bytes: Uint8Array) => {
      await mkdir(path.dirname(p), { recursive: true });
      await writeFile(p, bytes);
    },
    fetchImpl: (url: string) => fetch(url),
    base,
    publicExportBase,
    wikiBase,
    negative,
  };
  const resolve = async (slug: string): Promise<IconResult> => {
    const hashes = await getHashes();
    return resolveIcon(slug, { ...deps, hashOf: (s) => hashes.get(s) ?? null });
  };

  const broadcast = (p: IconPrefetchProgress): void => {
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send(IPC.ICONS_PREFETCH_PROGRESS, p);
    }
  };

  let inFlight: Promise<IconPrefetchProgress> | null = null;
  const prefetch = (): Promise<IconPrefetchProgress> => {
    if (inFlight !== null) return inFlight; // dedupe repeated clicks
    inFlight = (async () => {
      const db = await data.getItemDb();
      const slugs = new Set<string>();
      for (const e of db.entries) if (e.icon !== null) slugs.add(e.icon);
      // Relic art is a tiny set (a couple dozen files shared by quality),
      // but it lives in relics.json, not the item db — include it explicitly.
      const relicDb = await data.getRelicDb().catch(() => null);
      for (const t of relicDb?.tables ?? []) {
        for (const v of t.variants) if (v.icon !== null) slugs.add(v.icon);
      }
      const report = await prefetchIcons([...slugs], resolve, {
        concurrency: PREFETCH_CONCURRENCY,
        onProgress: (processed, total, failed) =>
          broadcast({ done: false, processed, total, failed }),
      });
      const final: IconPrefetchProgress = {
        done: true,
        processed: report.ok + report.failed,
        total: report.total,
        failed: report.failed,
      };
      broadcast(final);
      return final;
    })().finally(() => {
      inFlight = null;
    });
    return inFlight;
  };

  const clearCache = async (): Promise<void> => {
    negative.clear();
    await rm(cacheDir, { recursive: true, force: true });
  };

  protocol.handle(ICON_SCHEME, (request) => iconProtocolResponse(request.url, resolve));
  ipcMain.handle(IPC.ICONS_PREFETCH, () => prefetch());
  ipcMain.handle(IPC.ICONS_CLEAR_CACHE, () => clearCache());

  return { prefetch, clearCache };
}
/* v8 ignore stop */
