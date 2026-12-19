// Item-icon cache (UI plan M6.5d). Pure logic: slug validation, source URL,
// cache-then-fetch resolution. Electron protocol/IPC glue lives in
// service.ts (v8-ignored). Slugs are DE asset paths from item-db `icon`
// fields ("/Lotus/Interface/…png"), served by browse.wf with DE's own
// hash-addressed CDN (content.warframe.com/PublicExport<path>!<contentHash>)
// as fallback — the browse.wf mirror lags game updates, so post-sync icons
// only resolve through the hash form until the mirror catches up.

export const ICON_BASE_DEFAULT = "https://browse.wf";

/**
 * DE's live CDN asset root; serves every ExportImages-manifest image by
 * content hash. The "/PublicExport" segment is part of the address — the
 * origin alone 404s (verified against browse.wf's own resolver shape).
 */
export const PUBLIC_EXPORT_BASE_DEFAULT = "https://content.warframe.com/PublicExport";

/** Custom protocol the renderer loads icons through (registered in service.ts). */
export const ICON_SCHEME = "wfc-icon";

/** <img> src for a cached/fetched icon; path form preserves slug case. */
export function iconImgUrl(slug: string): string {
  return `${ICON_SCHEME}://static/${encodeIconPath(slug.replace(/^\//, ""))}`;
}

/** Inverse of iconImgUrl: protocol request URL -> slug (null if malformed). */
export function parseIconUrl(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== `${ICON_SCHEME}:` || u.hostname !== "static") return null;
  const p = u.pathname;
  if (p === "" || p === "/") return null; // wfc-icon://static with no slug
  try {
    // Authority form guarantees "" or a "/"-prefixed path; the leading slash
    // is part of the slug and required by iconFileName.
    return decodeURIComponent(p);
  } catch {
    return null;
  }
}

/**
 * DE asset slugs are multi-segment paths ("/Lotus/Interface/…/Ash.png").
 * Every segment must be a safe filename so the slug can never escape the
 * cache directory; basenames collide across folders (melee vs secondary
 * "Amphis.png"), so the flattened full path is the cache filename.
 */
export function iconFileName(slug: string): string | null {
  if (!slug.startsWith("/") || slug.includes("..")) return null;
  const segs = slug.slice(1).split("/");
  if (segs.length > 10) return null;
  for (const s of segs) if (!/^[\w.-]{1,96}$/.test(s)) return null;
  if (!/\.png$/.test(segs[segs.length - 1])) return null;
  const file = segs.join("_");
  return file.length <= 200 ? file : null;
}

function encodeIconPath(slug: string): string {
  return slug.split("/").map(encodeURIComponent).join("/");
}

export function iconSourceUrl(slug: string, base: string = ICON_BASE_DEFAULT): string {
  return base.replace(/\/+$/, "") + encodeIconPath(slug);
}

/**
 * DE's hash-addressed form of an asset path: "<base><slug>!<contentHash>".
 * The hash comes from PEP's ExportImages manifest (bundled at db:build into
 * resources/icon-hashes.json); browse.wf's own image resolver uses the same
 * URL shape. Path-only requests 404, so the hash is mandatory.
 */
export function publicExportUrl(
  slug: string,
  hash: string,
  base: string = PUBLIC_EXPORT_BASE_DEFAULT,
): string {
  return base.replace(/\/+$/, "") + encodeIconPath(slug) + "!" + hash;
}

/** Content hashes look like "00_VgbHfTbUXTP2KiDkzvlqlQ" (word chars, +, -, .). */
const CONTENT_HASH_SHAPE = /^[\w.+-]{4,64}$/;

/**
 * Normalizes resources/icon-hashes.json (slug -> DE content hash). Only
 * well-formed pairs survive: a corrupt resource must degrade to mirror-only
 * icon fetching, never break the protocol handler.
 */
export function parseIconHashes(value: unknown): Map<string, string> {
  const out = new Map<string, string>();
  if (typeof value !== "object" || value === null) return out;
  for (const [slug, hash] of Object.entries(value)) {
    if (slug.startsWith("/") && typeof hash === "string" && CONTENT_HASH_SHAPE.test(hash)) {
      out.set(slug, hash);
    }
  }
  return out;
}

/** Recently-failed slugs: don't re-hammer a blocked CDN while browsing. */
export class NegativeCache {
  private failed = new Set<string>();
  has(slug: string): boolean {
    return this.failed.has(slug);
  }
  add(slug: string): void {
    this.failed.add(slug);
  }
  clear(): void {
    this.failed.clear();
  }
  get size(): number {
    return this.failed.size;
  }
}

export interface IconDeps {
  /** Full cache path for a validated filename. */
  cachePathFor(fileName: string): string;
  readFile(path: string): Promise<Uint8Array | null>;
  writeFile(path: string, data: Uint8Array): Promise<void>;
  fetchImpl(
    url: string,
  ): Promise<{ ok: boolean; status: number; arrayBuffer(): Promise<ArrayBuffer> }>;
  base?: string;
  /** slug -> DE content hash (ExportImages); enables the content.warframe.com
   *  fallback for icons the browse.wf mirror doesn't carry yet. */
  hashOf?: (slug: string) => string | null;
  publicExportBase?: string;
  negative?: NegativeCache;
}

export type IconResult =
  { kind: "ok"; data: Uint8Array } | { kind: "invalid" } | { kind: "error"; message: string };

export async function resolveIcon(slug: string, deps: IconDeps): Promise<IconResult> {
  const file = iconFileName(slug);
  if (file === null) return { kind: "invalid" };
  if (deps.negative?.has(slug)) {
    return { kind: "error", message: "cached failure" };
  }
  const p = deps.cachePathFor(file);
  const cached = await deps.readFile(p);
  if (cached !== null && cached.byteLength > 0) return { kind: "ok", data: cached };

  // Sources in order: the browse.wf mirror first (keeps DE's CDN light),
  // then DE's hash-addressed CDN when we know the slug's content hash.
  // Only a total failure lands in the negative cache.
  const urls = [iconSourceUrl(slug, deps.base)];
  const hash = deps.hashOf?.(slug);
  if (hash) urls.push(publicExportUrl(slug, hash, deps.publicExportBase));
  const failures: string[] = [];
  for (const url of urls) {
    let res: Awaited<ReturnType<IconDeps["fetchImpl"]>>;
    try {
      res = await deps.fetchImpl(url);
    } catch (err) {
      failures.push(err instanceof Error ? err.message : String(err));
      continue;
    }
    if (!res.ok) {
      failures.push(`HTTP ${res.status}`);
      continue;
    }
    const data = new Uint8Array(await res.arrayBuffer());
    await deps.writeFile(p, data);
    return { kind: "ok", data };
  }
  deps.negative?.add(slug);
  return { kind: "error", message: failures.join("; ") };
}
