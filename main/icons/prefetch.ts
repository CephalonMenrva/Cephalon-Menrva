// main/icons/prefetch.ts — batched download runner (M6.5d), pure over an
// injected resolve fn so the service glue stays trivial.

import type { IconResult } from "./iconCache";

export interface PrefetchReport {
  total: number;
  ok: number;
  failed: number;
}

export async function prefetchIcons(
  slugs: string[],
  resolve: (slug: string) => Promise<IconResult>,
  opts: {
    concurrency: number;
    onProgress?(processed: number, total: number, failed: number): void;
  },
): Promise<PrefetchReport> {
  const total = slugs.length;
  const cap = Math.max(1, Math.floor(opts.concurrency));
  let processed = 0;
  let failed = 0;
  if (total > 0) opts.onProgress?.(0, total, 0);
  for (let i = 0; i < total; i += cap) {
    const results = await Promise.all(slugs.slice(i, i + cap).map((slug) => resolve(slug)));
    for (const r of results) {
      processed++;
      if (r.kind !== "ok") failed++;
    }
    opts.onProgress?.(processed, total, failed);
  }
  return { total, ok: processed - failed, failed };
}
