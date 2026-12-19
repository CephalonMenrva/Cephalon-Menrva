// db:build helper — bakes wiki.warframe.com page images into item-db slots
// whose icon is null because DE's manifests don't carry the art yet (the
// days-old Update 45 batch: Brysko, Kullervo Prime, Dabormu, Rain & Shine,
// Vondar, Rauta Prime, Vitrica Prime). The baked "/wiki/<file>" refs resolve
// at runtime against the wiki's flat /images/<file> URLs (main/icons/
// iconCache.ts), cache into userData like every other icon, and are never
// bundled (terms.html: no game art in the app). Graceful by design: an
// unreachable wiki or a filename outside the runtime ref charset leaves the
// slot null — letter tile, exactly like before this feature.

import { isWikiIconRef } from "../main/icons/iconCache";
import type { ItemDb } from "../main/data/itemDb/types";

const WIKI_API_DEFAULT = "https://wiki.warframe.com/api.php";

/** MediaWiki caps multi-title queries at 50; stay under it. */
const BATCH = 50;

/**
 * Candidate wiki page titles for an item name, best first. Prime items live
 * on slash-subpage titles ("Kullervo Prime" -> "Kullervo/Prime"); everything
 * else resolves by plain name (the query's redirects=1 absorbs the rest —
 * "Rain & Shine" and friends normalize server-side).
 */
export function wikiTitleCandidates(name: string): string[] {
  const base = name.trim();
  return base.endsWith(" Prime") ? [base, `${base.slice(0, -" Prime".length)}/Prime`] : [base];
}

interface WikiPage {
  title?: string;
  missing?: string;
  pageimage?: string;
}

interface WikiQuery {
  pages?: Record<string, WikiPage>;
  normalized?: Array<{ from: string; to: string }>;
  redirects?: Array<{ from: string; to?: string; "*"?: string }>;
}

/**
 * MediaWiki pageimages payload -> requested-title -> image filename. Every
 * name we might have asked for maps to the page's image: the canonical title
 * itself, plus normalization/redirect sources pointing at the target page.
 */
export function parsePageImages(json: unknown): Map<string, string> {
  const out = new Map<string, string>();
  const q = (json as { query?: WikiQuery } | null)?.query;
  if (!q?.pages) return out;
  const pages = Object.values(q.pages);
  const byTitle = new Map<string, WikiPage>();
  for (const p of pages) if (typeof p.title === "string" && !p.missing) byTitle.set(p.title, p);
  for (const p of pages) if (p.title && p.pageimage) out.set(p.title, p.pageimage);
  for (const r of q.normalized ?? []) {
    const target = byTitle.get(r.to);
    if (target?.pageimage) out.set(r.from, target.pageimage);
  }
  for (const r of q.redirects ?? []) {
    const to = r.to ?? r["*"];
    const target = to === undefined ? undefined : byTitle.get(to);
    if (target?.pageimage) out.set(r.from, target.pageimage);
  }
  return out;
}

export interface WikiIconDeps {
  fetchImpl(url: string): Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
  api?: string;
  log?(msg: string): void;
}

/**
 * Bakes "/wiki/<file>" refs into every null-icon entry the wiki can
 * resolve — the post-sync "new content" case (Update 45 batch). Blueprint
 * parts and craft ingredients stay out of scope on purpose: their nulls are
 * a different (old-content) phenomenon, and wiki lead images for generic
 * names ("Nunchaku" -> Ninkondi art) are less honest than letter tiles.
 * Mutates db in place and returns how many refs landed. Each batch failure
 * is logged and skipped — the build never dies on wiki trouble.
 */
export async function applyWikiIcons(db: ItemDb, deps: WikiIconDeps): Promise<number> {
  const api = deps.api ?? WIKI_API_DEFAULT;
  const slots: Array<{ name: string; set: (ref: string) => void }> = [];
  for (const e of db.entries) {
    if (e.icon === null) slots.push({ name: e.name, set: (r) => void (e.icon = r) });
  }
  if (slots.length === 0) return 0;

  // One batched API round-trip per 50 candidate titles, then first
  // candidate-with-an-image wins per slot (slash form is the fallback).
  const candidates = slots.map((s) => wikiTitleCandidates(s.name));
  const titles = [...new Set(candidates.flat())];
  const images = new Map<string, string>();
  for (let i = 0; i < titles.length; i += BATCH) {
    const chunk = titles.slice(i, i + BATCH);
    const url =
      api +
      "?action=query&format=json&redirects=1&prop=pageimages&piprop=name" +
      "&titles=" +
      encodeURIComponent(chunk.join("|"));
    try {
      const res = await deps.fetchImpl(url);
      if (!res.ok) {
        deps.log?.(`wiki icons: HTTP ${res.status}, batch skipped`);
        continue;
      }
      for (const [k, v] of parsePageImages(await res.json())) images.set(k, v);
    } catch (err) {
      deps.log?.(`wiki icons: ${err instanceof Error ? err.message : String(err)}, batch skipped`);
    }
  }

  let baked = 0;
  for (let i = 0; i < slots.length; i++) {
    for (const c of candidates[i]) {
      const file = images.get(c);
      if (!file) continue;
      const ref = `/wiki/${file}`;
      // Single source of truth for the ref charset: main/icons/iconCache.ts.
      if (isWikiIconRef(ref)) {
        slots[i].set(ref);
        baked++;
      }
      break;
    }
  }
  return baked;
}