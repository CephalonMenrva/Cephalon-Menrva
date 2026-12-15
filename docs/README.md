# Cephalon Menrva — website

Static GitHub Pages site for the app. **No build step**: plain HTML/CSS/JS,
served straight from this folder by GitHub Pages (Settings → Pages →
"Deploy from a branch", branch `main`, folder `/docs`).

The look is cloned from the app: Orokin-gold tokens and the bundled Rajdhani +
Barlow fonts (SIL OFL 1.1 — license texts live in `assets/fonts/`).

## Layout

```
docs/
├─ index.html          landing page (hero, ban callout, feature tabs, themes, FAQ teaser)
├─ faq.html            full FAQ
├─ privacy.html        privacy policy
├─ terms.html          terms of service (memory-scan consent etc.)
├─ CNAME.example       rename to CNAME once you own the domain (see below)
├─ docs/               documentation pages (install, inventory, completion, relics, troubleshooting)
└─ assets/
   ├─ css/site.css     all styling + design tokens + @font-face
   ├─ js/site.js       mobile nav, feature tabs, footer year
   ├─ fonts/           woff2 + OFL licenses
   ├─ img/logo.png     logo & favicon (swap for a real brand mark anytime)
   └─ screenshots/     app captures — see screenshots/README.md for the list
```

## Previewing locally

Everything is relative, so this works three ways:

- open `index.html` directly in a browser (`file://` is fine), or
- `npx serve docs` from the repo root, or
- any static file server pointed at this folder.

## Editing notes

- Colors live once, in `:root` at the top of `assets/css/site.css` — they
  mirror the app's `src/styles/tokens.css` (orokin-gold preset). If the app's
  tokens ever change, change them here too.
- Header/footer markup is repeated per page (no templating, on purpose — it
  keeps the "no build step" promise). Change one page, copy the diff.
- Page copy is hand-written from the app README; when app behaviour changes
  (new settings, new sources), update the README **and** the matching docs
  page.
- Screenshots: replace the placeholder PNGs in `assets/screenshots/` with
  real captures using the same filenames (list in
  `assets/screenshots/README.md`).

## Going live

1. **Enable Pages:** repo → Settings → Pages → Source: *Deploy from a branch*
   → Branch: `main`, folder: `/docs` → Save. The site appears at
   `https://CephalonMenrva.github.io/Cephalon-Menrva/` within a minute or two.
2. **Custom domain (once you own one):**
   1. Copy `CNAME.example` to `CNAME` and put your real domain in it.
   2. At your DNS provider: four A records for the apex
      (`185.199.108.108`, `185.199.108.109`, `185.199.108.110`,
      `185.199.108.111`) and a CNAME for `www` →
      `CephalonMenrva.github.io`.
   3. Wait for DNS to propagate (minutes to hours), then repo → Settings →
      Pages → tick **Enforce HTTPS**.
3. **Do not commit a `CNAME` file before you own the domain.** GitHub Pages
   redirects the `github.io` URL to whatever the CNAME says — with an
   unregistered domain the site becomes unreachable. That's why the template
   ships as `CNAME.example`.

## What this site is not

No analytics, no cookies, no third-party scripts — GitHub Pages serves static
files and nothing more. (Details on the [privacy page](privacy.html).)