# ADR-0002 · Static SPA, zero runtime egress, offline PWA

Date: 2026-07-16
Status: Accepted
Tags: deployment, privacy, pwa

## Context

"Process happens client-side and no data is sent to the server." We need
an exact semantics, because static hosts still technically serve bytes
over HTTP and "no server" can mean several things.

## Decision

`offline-toolkit` is a **static SPA, zero runtime API egress, offline
PWA**, deployable to any static host (GitHub Pages, Cloudflare Pages,
S3, etc.).

- Build output is static HTML/JS/WASM only. No runtime server, no edge
  functions, no SSR.
- At runtime the page makes **zero network requests carrying user
  data**. All processing happens in-browser. No analytics/telemetry
  that touches user content is permitted.
- Service worker caches **build assets only** (HTML, JS, WASM, fonts),
  never user files. Makes the toolkit installable and usable offline.
- All third-party libraries are bundled locally — no CDN at runtime.
  (See Q5 / ADR-0005.)

## Consequences

- No file:// requirement (which would break service workers and some
  WASM features); HTTP-static hosting is fine.
- Dependency strategy must favour self-contained bundles. (Drives Q5.)
- A Content-Security-Policy is a *proof* of the privacy promise — see
  Q3.
- No auth, no backend → state/persistence has to be local-only. (See
  Q10.)
- Listed claim to users: "your bytes never leave your browser." CSP
  is the technical version of that promise.