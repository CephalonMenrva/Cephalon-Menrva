// inventory.php fetch + authz caching (SPEC §4 steps 3-5). Pure logic over an
// injected fetch; the scan layer feeds it the authz string.

export class InventoryFetchError extends Error {}

// Same hosts WFHelper/senpai use; primary first, mobile fallback.
export const INVENTORY_URLS = [
  "https://api.warframe.com/api/inventory.php",
  "https://mobile.warframe.com/api/inventory.php",
] as const;

export interface FetchResponseLike {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}
export type FetchLike = (url: string) => Promise<FetchResponseLike>;

/**
 * Log-safe summary of an authz string: the account id only, never the nonce
 * (the nonce is session-auth material and must not reach the log file).
 */
export function describeAuthz(authz: string): string {
  const m = /accountId=([^&\s]*)/.exec(authz);
  return m?.[1] ?? "unknown";
}

/**
 * GET inventory.php with the authz query string, trying each host in order.
 * authz must already start with "?" (the scan layer builds it that way).
 */
export async function fetchInventoryJson(authz: string, fetchImpl: FetchLike): Promise<string> {
  if (!authz.startsWith("?accountId=")) throw new InventoryFetchError("authz string is malformed");
  const problems: string[] = [];
  for (const base of INVENTORY_URLS) {
    try {
      const res = await fetchImpl(base + authz);
      if (res.ok) return await res.text();
      problems.push(`${base} -> HTTP ${res.status}`);
    } catch (e) {
      problems.push(`${base} -> ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  throw new InventoryFetchError(`inventory fetch failed: ${problems.join("; ")}`);
}

/**
 * Authz cache (senpai README: the string stays valid for the lifetime of the
 * game process). Keyed by pid: a game restart changes the pid and invalidates.
 */
export class AuthzCache {
  private pid: number | null = null;
  private authz: string | null = null;

  get(pid: number): string | null {
    return this.pid === pid ? this.authz : null;
  }

  set(pid: number, authz: string): void {
    this.pid = pid;
    this.authz = authz;
  }

  clear(): void {
    this.pid = null;
    this.authz = null;
  }
}
