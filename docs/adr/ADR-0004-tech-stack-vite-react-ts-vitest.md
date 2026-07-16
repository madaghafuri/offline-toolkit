# ADR-0004 · Tech stack: Vite + React + TypeScript + vitest, on Cloudflare Pages (static only)

Date: 2026-07-16
Status: Accepted
Tags: stack, build, deploy

## Context

The stack must (a) bundle WASM + Web Workers locally (ADR-0003),
(b) work under a strict CSP, (c) blast a static folder out of the
build, and (d) be deployable on Cloudflare Pages.

## Decision

- **Language:** TypeScript. Type safety across the three render
  targets (raster, structured PDF, zipped XML) is worth a lot here.
- **Build tool:** Vite. Bundles WASM and Workers natively, ships a
  static folder, supports the libraries we'll pick in Q5.
- **UI framework:** React. Large, well-understood, fits a multi-tool
  UI. Scoped styling via CSS modules or vanilla-extract — *no*
  runtime `styled-components` (would require `style-src 'unsafe-inline'`
  indefinitely; ADR-0003 keeps it as a temporary concession to revisit
  when styling choice is locked). Actually prefer CSS modules so we
  can tighten CSP to `style-src 'self'`.
- **Test runner:** vitest. JS-native, fits Vite workflow.
- **Deploy target:** Cloudflare Pages, **static only**. No Cloudflare
  Functions, no Workers — those would reintroduce a runtime server and
  violate ADR-0002. The Pages project serves the static `dist/`
  directly via Cloudflare's CDN for *build assets only*. User data
  never transits this CDN — processing stays in the browser.

## Consequences

- **SPA routing caveat:** Cloudflare Pages needs a `_redirects` file
  with `/* /index.html 200` so client-side routes resolve to the SPA
  shell. Add to build output.
- **CSP tightening path:** if we commit to CSS modules only, drop
  `style-src 'unsafe-inline'` → update ADR-0003.
- **PWA service worker:** ensure it does not register against the
  Cloudflare origin in a way that proxies user data — only assets.
  Trivial since the SW caches only build assets (ADR-0002).
- **Strictness:** the Cloudflare Pages deploy config must have
  Functions explicitly disabled, so an accidental `/functions/`
  directory does not get promoted to a Worker.