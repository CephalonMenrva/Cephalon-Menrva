# WF data bump — checklist

When to use: every time `@wfcd/items` and/or `warframe-public-export-plus`
(the two packages that feed `resources/item-db.json`) gets a version bump.

Why this exists: the PEP 0.6.14 / @wfcd/items 1.1276.58 bump moved the item
count 761 → 768. The e2e spec still pinned 761, and a CI `npm ci` failure on
the same window meant nobody saw the red until much later. The count pins are
now derived (see below), and this checklist covers the rest of the bump so
nothing else is discovered by accident.

## Steps

1. **Bump the packages** in `package.json`, then `npm install` so
   `package-lock.json` moves with them (the pre-commit lockfile guard refuses
   the commit otherwise).
2. **Rebuild the bundled data**: `npm run db:build`. This regenerates
   `resources/item-db.json`, `drop-rows.json`, `relics.json` and
   `crafting-usage.json` from the installed packages, and the log prints the
   new entry count + per-category breakdown — worth pasting into the
   CHANGELOG entry. Drop data reads `.cache/drop-data-cache.json` when fresh
   and otherwise fetches drops.warframestat.us (network required).
3. **Regenerate the golden fixtures**: `npm run db:fixtures`. Cheap to always
   run; review the `tests/fixtures/**` diff — fixture slices come straight
   from the installed packages, so data bumps can shift them.
4. **Commit it all together**: `package.json`, `package-lock.json`,
   `resources/*.json`, `tests/fixtures/**` (if it changed). One logical
   change, one commit — a half-landed bump is exactly what broke CI last time.
5. **Quality gates**: `npm run lint`, `npm run typecheck`, `npm test`,
   `npm run test:e2e`. If the packaged build matters for the bump, also
   `npm run dist:win -- --publish never` + `npm run test:packaged`.

## Where item counts live

| Location                                            | Kind                                          | Action on a bump          |
| --------------------------------------------------- | --------------------------------------------- | ------------------------- |
| `resources/item-db.json`                            | the source of truth (`entries[]`)             | step 2 regenerates it     |
| `tests/e2e/app.e2e.spec.ts`                         | derived from `item-db.json` at runtime        | none — no manual pin      |
| `tests/src/statusbar.test.tsx`, `settingsView.test.tsx` | synthetic mocks (wiring/format only)      | none                      |
| `docs/index.html`, `docs/docs/completion.html`      | website marketing copy ("… craftable items")  | update by hand at release |

The e2e assertions read the same file the app loads in a dev checkout
(`main/data/service.ts` → `app.getAppPath()/resources/item-db.json`), so
"what the app shows" and "what the spec expects" cannot drift apart. The
assertions still catch broken wiring — e.g. the old regression where the
"data:" segment rendered hardcoded "not loaded" while the DB was loaded.

**If e2e ever fails on the item count, the count is not the bug** — the spec
reads whatever `item-db.json` says, so a mismatch means something else moved
(loader, IPC status, resource packaging). Check `npm run db:build` output
against the committed `resources/item-db.json` first.