// Drop-data fetch + hash cache glue (SPEC M2.3). All side effects (fetch,
// file IO) are injected so this stays 100% covered; production callers wire
// it to node fs / global fetch (scripts/, and the M4 Electron service).

import { type RawDropData } from "./dropData";

export interface DropDataCache {
  hash: string;
  fetchedAt: string; // ISO
  data: RawDropData;
}

export interface DropFetchDeps {
  cachePath: string;
  fetchImpl: (
    url: string,
  ) => Promise<{ ok: boolean; status?: number; json: () => Promise<unknown> }>;
  readFile: (path: string) => Promise<string | null>;
  writeFile: (path: string, content: string) => Promise<void>;
  now?: () => Date;
  /** Re-fetch even on matching hash once the cache exceeds this age. */
  maxAgeMs?: number;
  baseUrl?: string;
}

export interface DropFetchResult {
  data: RawDropData;
  fromCache: boolean;
  hash: string | null;
}

const DEFAULT_BASE = "https://drops.warframestat.us/data/";

function parseCache(raw: string): DropDataCache | null {
  try {
    const parsed = JSON.parse(raw) as DropDataCache;
    if (typeof parsed.hash !== "string" || !parsed.data) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Load drop data: reuse the cache when drops.info.json hash matches (and is
 * fresh); refetch otherwise. Falls back to a stale cache when offline.
 */
export async function loadDropData(deps: DropFetchDeps): Promise<DropFetchResult> {
  const { cachePath, fetchImpl, readFile, writeFile } = deps;
  const baseUrl = deps.baseUrl ?? DEFAULT_BASE;
  const now = (deps.now ?? (() => new Date()))();
  const maxAgeMs = deps.maxAgeMs ?? Infinity;

  const cachedText = await readFile(cachePath);
  const cached = cachedText === null ? null : parseCache(cachedText);

  let infoHash: string | null = null;
  let infoOk = false;
  try {
    const info = await fetchImpl(`${baseUrl}info.json`);
    if (info.ok) {
      const body = (await info.json()) as { hash?: string };
      if (typeof body.hash === "string") {
        infoHash = body.hash;
        infoOk = true;
      }
    }
  } catch {
    // offline — handled via cache fallback below
  }

  if (cached && infoOk && cached.hash === infoHash) {
    const ageMs = now.getTime() - Date.parse(cached.fetchedAt);
    if (Number.isFinite(ageMs) && ageMs <= maxAgeMs) {
      return { data: cached.data, fromCache: true, hash: infoHash };
    }
  }

  try {
    const res = await fetchImpl(`${baseUrl}all.json`);
    if (!res.ok) throw new Error(`drops all.json HTTP ${res.status ?? "error"}`);
    const data = (await res.json()) as RawDropData;
    const cache: DropDataCache = { hash: infoHash ?? "", fetchedAt: now.toISOString(), data };
    try {
      await writeFile(cachePath, JSON.stringify(cache));
    } catch {
      // cache write failure must not break loading
    }
    return { data, fromCache: false, hash: infoHash };
  } catch {
    if (cached) return { data: cached.data, fromCache: true, hash: cached.hash };
    throw new Error(`drop data unavailable and no cache at ${cachePath}`);
  }
}
