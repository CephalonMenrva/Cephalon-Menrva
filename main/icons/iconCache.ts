// Item-icon cache (UI plan M6.5d). Pure logic: slug validation, source URL,
// cache-then-fetch resolution. Electron protocol/IPC glue lives in
// service.ts (v8-ignored). WFM slugs come from item-db `icon` fields.

export const ICON_BASE_DEFAULT = "https://warframe.market/static/assets/";

/** Custom protocol the renderer loads icons through (registered in service.ts). */
export const ICON_SCHEME = "wfc-icon";

/** <img> src for a cached/fetched icon; path form preserves slug case. */
export function iconImgUrl(slug: string): string {
  return `${ICON_SCHEME}://static/${slug}`;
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
  const p = u.pathname.startsWith("/") ? u.pathname.slice(1) : u.pathname;
  if (p === "") return null; // wfc-icon://static with no slug
  try {
    return decodeURIComponent(p);
  } catch {
    return null;
  }
}

/** WFM icon slugs are flat PNG filenames; anything else is rejected so the
 * slug can never escape the cache directory. */
export function iconFileName(slug: string): string | null {
  if (slug.includes("..")) return null;
  return /^[\w.-]{1,96}\.png$/.test(slug) ? slug : null;
}

export function iconSourceUrl(slug: string, base: string = ICON_BASE_DEFAULT): string {
  return base + encodeURIComponent(slug);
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
  let res: Awaited<ReturnType<IconDeps["fetchImpl"]>>;
  try {
    res = await deps.fetchImpl(iconSourceUrl(slug, deps.base));
  } catch (err) {
    deps.negative?.add(slug);
    return { kind: "error", message: err instanceof Error ? err.message : String(err) };
  }
  if (!res.ok) {
    deps.negative?.add(slug);
    return { kind: "error", message: `HTTP ${res.status}` };
  }
  const data = new Uint8Array(await res.arrayBuffer());
  await deps.writeFile(p, data);
  return { kind: "ok", data };
}
