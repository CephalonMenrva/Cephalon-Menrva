# Code-signing plan (M6.6)

Status: **planned** — v0.2.0 ships unsigned. Auto-update (M6.4) already
works without signatures because electron-updater verifies file hashes
from `latest.yml`; signing only removes SmartScreen/AV friction.

## Why sign

- Windows SmartScreen blocks unsigned downloads with "unknown publisher"
  and AV tools flag unsigned Electron exes more aggressively.
- The auto-update flow itself needs no signing; SmartScreen repuation
  builds per-publisher over time, so signing early compounds.

## Current artifacts and what signing means for each

| Artifact             | Today       | After signing                                   |
| -------------------- | ----------- | ----------------------------------------------- |
| NSIS `Setup .exe`    | unsigned    | signed installer **and** inner app `exe`/`dll`s |
| Portable `.exe`      | unsigned    | signed executable                               |
| AppImage             | n/a (Linux) | unchanged (Linux has no Authenticode)           |
| MSIX (new, optional) | —           | Store-signed for free via ingestion             |

electron-builder emits **NSIS `.exe`**, not MSI. If an MSI is ever wanted,
it would come from `electron-wix-msi` as an extra target — not planned;
NSIS covers Windows installs.

## Route A (primary): SignPath Foundation — free for open source

[SignPath Foundation](https://signpath.org/) provides free Authenticode
code-signing certificates to open-source projects.

How it fits this repo:

1. Apply via SignPath's open-source request (project must be public with
   license — both true; MIT). Approval gives an organization + project id.
2. Signing runs in CI through SignPath's GitHub Actions workflow: build
   artifacts locally/Actions → upload to SignPath → SignPath signs with
   their certificate → signed files come back. Nothing secret is stored on
   this machine; the only credential is `SIGNPATH_API_TOKEN`.
3. electron-builder integration: SignPath ships a signtool shim /
   electron-builder signing example (`signAndEditExecutable` + their
   CLI), so `npm run dist:win` can sign the NSIS installer, the portable
   exe, and the inner binaries in one pass.
4. `latest.yml` must be generated **after** signing (hashes change), i.e.
   sign inside the same `electron-builder` run, not as a post-process.

Notes / risks:

- SignPath Foundation uses OV certificates (not EV) — SmartScreen
  reputation is earned over downloads/time, the first signed releases may
  still warn until reputation builds.
- Requires the repo to stay open-source and reasonably popular; if that
  ever lapses, Route C is the fallback.

## Route B (alternative): Microsoft Store MSIX — free Store signing

electron-builder can emit an **MSIX** package (`--win msix`). Microsoft
Store ingestion signs Store packages for free and the Store also handles
distribution + updates.

Trade-offs (why it's alternative, not primary):

- Store listing (name, age rating, privacy policy) and manual
  certification review per release.
- Electron on MSIX runs in a packaged-app sandbox: userData paths move
  into `%LOCALAPPDATA%\Packages\…` — existing users' `%APPDATA%\
Cephalon Menrva` data would not carry over without a migration step.
- Auto-update: the Store updates the app itself; electron-updater must be
  disabled for MSIX builds (keep GitHub Releases for the .exe builds).

Keeps GitHub Releases as the primary channel; the Store can come later.

## Route C (fallback): Azure Trusted Signing

~$10/month, needs verified legal-entity identity (individual
self-verification available in some regions). Only worth it if both
free routes fall through. electron-builder supports it natively
(`azureTrustedSigning` config).

## Decision + checklist (when we pick up M6.6)

- [ ] Keep GitHub Releases + electron-updater as the update channel
      (unchanged from M6.4).
- [ ] Primary: apply to SignPath Foundation for the free OSS certificate.
- [ ] Add a GitHub Actions release workflow: `npm ci` → `npm run dist` →
      SignPath sign step → publish release with signed artifacts +
      `latest*.yml`.
- [ ] Add `win.signtoolOptions` / SignPath env plumbing to
      `package.json > build` behind CI-only env vars
      (`SIGNPATH_API_TOKEN`, `SIGNPATH_ORGANIZATION_ID`,
      `SIGNPATH_PROJECT_ID`) so local `npm run dist:win` still works
      unsigned.
- [ ] Manual plan §9.2: SmartScreen behavior on signed downloads,
      updater round-trip on signed builds.
- [ ] Defer MSIX/Store until user-data migration + Store listing work is
      scheduled.
